import { computed, inject, Injectable, signal } from '@angular/core';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Result } from '@/shared/kernel/domain/result';
import { normalizeForComparison } from '@/shared/kernel/domain/text';
import type { GeocoderScope, PlaceCandidate } from '../application/geocoder';
import type { PlanChange } from '../application/plan-editor';
import {
  AddRouteStop,
  MoveRouteStop,
  RemoveRouteStop,
  SetStopNights,
} from '../application/route-stop.use-cases';
import { SearchPlacesQuery } from '../application/search-places.query';
import { ToggleCountry } from '../application/toggle-country.use-case';
import { GetTripPlanQuery } from '../application/trip-plan.use-cases';
import { countryNameEs } from '../domain/country-names-es';
import {
  parseCountryKey,
  type CountryKey,
  type CountryRef,
  type PaintedCountries,
  type PaintedCountry,
  type PaintStyle,
} from '../domain/painted-country';
import type { Place, Stop } from '../domain/stop';
import { editingRoute, type TripPlan } from '../domain/trip-plan';
import { CATEGORY_LABELS, countryTooltip, DEFAULT_BRUSH } from './country-categories';
import { toMapStops } from './map-stops';
import { locateCountry } from './map/locate-country';
import type { CountryDescriber, MapCountry } from './map/map-view-model';
import { WORLD_ATLAS_LOADER, type CountryShape } from './map/world-atlas';
import { planErrorMessage } from './planning-messages';

/** País del atlas con su nombre en español, para la lista y el buscador. */
export interface PlannerCountry extends MapCountry {
  readonly nameEs: string;
  /** Nombres en español e inglés normalizados, para buscar sin tildes ni mayúsculas. */
  readonly search: string;
}

/** Resultados del buscador de ciudades: lista rápida mientras se escribe, o el mundo (Nominatim). */
export interface PlaceSearch {
  readonly scope: GeocoderScope;
  readonly status: 'idle' | 'loading' | 'done' | 'error';
  readonly results: readonly PlaceCandidate[];
}

const NO_SEARCH: PlaceSearch = { scope: 'popular', status: 'idle', results: [] };
const NO_STOPS: readonly Stop[] = [];
/** Total de países del atlas mientras no ha cargado (RN-32, legacy l. 7019). */
const ATLAS_TOTAL = 177;

/**
 * Estado del Planificador (TV1-027) con Signals. Solo invoca casos de uso: no conoce el almacenamiento.
 * Los cambios del plan se encadenan, así dos clics seguidos no chocan al guardar (O2).
 */
@Injectable()
export class PlannerStore {
  private readonly getPlan = inject(GetTripPlanQuery);
  private readonly toggleCountry = inject(ToggleCountry);
  private readonly addRouteStop = inject(AddRouteStop);
  private readonly removeRouteStop = inject(RemoveRouteStop);
  private readonly moveRouteStop = inject(MoveRouteStop);
  private readonly setStopNights = inject(SetStopNights);
  private readonly searchPlaces = inject(SearchPlacesQuery);
  private readonly loadAtlas = inject(WORLD_ATLAS_LOADER);

  private tripId: TripId | null = null;
  private queue: Promise<void> = Promise.resolve();
  private searchRun = 0;
  private shapes: readonly CountryShape[] = [];

  private readonly plan = signal<TripPlan | null>(null);
  readonly countries = signal<readonly PlannerCountry[]>([]);
  readonly brush = signal<PaintStyle>(DEFAULT_BRUSH);
  /** RN-30, «Pintar país al añadir» (legacy `autoPaintCountry`, activado por defecto). */
  readonly autoPaint = signal(true);
  readonly search = signal<PlaceSearch>(NO_SEARCH);
  /** Último cambio, para la región `aria-live` (legacy `showToast`). */
  readonly announcement = signal('');
  readonly error = signal<string | null>(null);

  readonly painted = computed<PaintedCountries>(() => this.plan()?.paintedCountries ?? {});
  /** Paradas de la ruta en edición (C2). */
  readonly stops = computed(() => {
    const plan = this.plan();
    return plan ? editingRoute(plan).stops : NO_STOPS;
  });
  readonly mapStops = computed(() => toMapStops(this.stops()));
  readonly paintedColors = computed<ReadonlyMap<string, string>>(
    () => new Map(Object.entries(this.painted()).map(([key, c]) => [key, c.color])),
  );
  readonly paintedCount = computed(() => Object.keys(this.painted()).length);
  readonly total = computed(() => this.countries().length || ATLAS_TOTAL);
  /** Porcentaje del mundo pintado, redondeado (RN-32). */
  readonly percent = computed(() => Math.round((this.paintedCount() / this.total()) * 100));

  /** Tooltip del mapa: nombre en español y estado del país. */
  readonly describe: CountryDescriber = (country) =>
    countryTooltip(countryNameEs(country.nameEn), this.paintedOf(country.key));

  paintedOf(key: string): PaintedCountry | undefined {
    const painted = this.painted();
    return Object.hasOwn(painted, key) ? painted[key as CountryKey] : undefined;
  }

  /** Abre el plan de un viaje. Sin plan (viaje recién creado), empieza vacío. */
  async open(tripId: TripId): Promise<void> {
    this.tripId = tripId;
    this.error.set(null);
    this.announcement.set('');
    this.search.set(NO_SEARCH);
    void this.loadCountries();
    try {
      const plan = await this.getPlan.execute(tripId);
      if (this.tripId === tripId) this.plan.set(plan);
    } catch {
      if (this.tripId === tripId) {
        this.plan.set(null);
        this.error.set(planErrorMessage(domainError('PLAN_UNAVAILABLE', 'Sin plan legible')));
      }
    }
  }

  // ------------------------------------------------------------ países

  /** Pinta, recolorea o desmarca un país con el pincel actual (RN-31). */
  paint(country: MapCountry): Promise<void> {
    const key = parseCountryKey(country.key);
    if (!key) return Promise.resolve();
    const nameEs = countryNameEs(country.nameEn);
    const brush = this.brush();
    return this.run(
      (tripId) =>
        this.toggleCountry.execute({
          tripId,
          country: { key, nameEs, nameEn: country.nameEn },
          brush,
        }),
      (outcome) =>
        outcome === 'unpainted'
          ? `${nameEs} desmarcado`
          : `${nameEs} ${outcome === 'painted' ? 'pintado' : 'actualizado'} como ${CATEGORY_LABELS[brush.category]}`,
    );
  }

  // ------------------------------------------------------------ paradas

  /**
   * Busca ciudades. `popular` responde al escribir, sin red; `world` va a Nominatim y solo se lanza al
   * pulsar «Buscar» (legacy l. 7470–7520). Si llega una búsqueda nueva, la anterior se descarta.
   */
  async searchPlace(query: string, scope: GeocoderScope): Promise<void> {
    const run = ++this.searchRun;
    if (!query.trim()) {
      this.search.set(NO_SEARCH);
      return;
    }
    if (scope === 'world') this.search.set({ scope, status: 'loading', results: [] });
    const result = await this.searchPlaces.execute(query, scope);
    if (run !== this.searchRun) return;
    this.search.set(
      result.ok
        ? { scope, status: 'done', results: result.value }
        : { scope, status: 'error', results: [] },
    );
  }

  clearSearch(): void {
    this.searchRun++;
    this.search.set(NO_SEARCH);
  }

  /** Añade la ciudad al final de la ruta en edición, con el pincel actual (legacy `addCityPin`). */
  addPlace(candidate: PlaceCandidate): Promise<void> {
    const shape = this.shapes.length ? locateCountry(this.shapes, candidate) : null;
    const country: CountryRef | null = shape
      ? { key: shape.key as CountryKey, nameEs: countryNameEs(shape.nameEn), nameEn: shape.nameEn }
      : null;
    const place: Place = {
      name: candidate.name,
      countryKey: country?.key ?? null,
      countryNameEs: candidate.countryNameEs || country?.nameEs || '',
      countryNameEn: country?.nameEn ?? candidate.countryNameEn,
      point: candidate.point,
    };
    const paint = this.brush();
    this.clearSearch();
    return this.run(
      (tripId) =>
        this.addRouteStop.execute({
          tripId,
          place,
          paint,
          autoPaintCountry: this.autoPaint() ? country : null,
        }),
      (added) =>
        `${place.name} añadida${added.visit > 1 ? ' de nuevo' : ''} (Parada #${added.position})`,
    );
  }

  removeStop(stop: Stop): Promise<void> {
    return this.run(
      (tripId) => this.removeRouteStop.execute({ tripId, stopId: stop.id }),
      () => `${stop.place.name} eliminada`,
    );
  }

  /** Sube (−1) o baja (+1) una parada (legacy `moveCityOrder`). */
  moveStop(stop: Stop, direction: -1 | 1): Promise<void> {
    const index = this.stops().findIndex((s) => s.id === stop.id);
    const toIndex = index + direction;
    if (index < 0 || toIndex < 0 || toIndex >= this.stops().length) return Promise.resolve();
    return this.run(
      (tripId) => this.moveRouteStop.execute({ tripId, stopId: stop.id, toIndex }),
      () => `${stop.place.name} ahora es la parada #${toIndex + 1}`,
    );
  }

  setNights(stop: Stop, nights: number): Promise<void> {
    return this.run(
      (tripId) => this.setStopNights.execute({ tripId, stopId: stop.id, nights }),
      () => `${stop.place.name}: ${nights} ${nights === 1 ? 'noche' : 'noches'}`,
    );
  }

  // ------------------------------------------------------------ común

  /** Encadena el comando, aplica el plan que devuelve y anuncia el cambio, o muestra el error. */
  private run<T>(
    command: (tripId: TripId) => Promise<Result<PlanChange<T>, DomainError>>,
    announce: (value: T) => string,
  ): Promise<void> {
    const next = this.queue.then(async () => {
      const tripId = this.tripId;
      if (!tripId) return;
      const result = await command(tripId);
      if (this.tripId !== tripId) return;
      if (!result.ok) {
        this.error.set(planErrorMessage(result.error));
        return;
      }
      this.error.set(null);
      this.plan.set(result.value.plan);
      const message = announce(result.value.value);
      if (message) this.announcement.set(message);
    });
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async loadCountries(): Promise<void> {
    if (this.countries().length) return;
    try {
      const shapes = await this.loadAtlas();
      this.shapes = shapes;
      this.countries.set(
        shapes
          .map(({ key, nameEn }) => {
            const nameEs = countryNameEs(nameEn);
            return { key, nameEn, nameEs, search: normalizeForComparison(`${nameEs} ${nameEn}`) };
          })
          .sort((a, b) => a.nameEs.localeCompare(b.nameEs, 'es')),
      );
    } catch {
      // El mapa ya avisa y ofrece reintentar; la lista se queda vacía.
    }
  }
}

import { computed, inject, Injectable, signal } from '@angular/core';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { RouteId, TripId } from '@/shared/kernel/domain/ids';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { Result } from '@/shared/kernel/domain/result';
import { normalizeForComparison } from '@/shared/kernel/domain/text';
import type { GeocoderScope, PlaceCandidate } from '../application/geocoder';
import type { PlanChange } from '../application/plan-editor';
import {
  AddRouteStop,
  MoveRouteStop,
  RemoveRouteStop,
  SetLegConnection,
  SetStopNights,
  SetStopTransport,
} from '../application/route-stop.use-cases';
import {
  CreateRoute,
  DeleteRoute,
  RenameRoute,
  SelectEditingRoute,
  SetAgendaRoute,
} from '../application/route.use-cases';
import { SearchPlacesQuery } from '../application/search-places.query';
import { ToggleCountry } from '../application/toggle-country.use-case';
import { UpdateRouteStyle } from '../application/update-route-style.use-case';
import { DEFAULT_ROUTE_STYLE, type RouteStyle } from '../domain/plan-settings';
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
import { MAX_ROUTES, type Route } from '../domain/route';
import { routeDistanceKm, routeNights } from '../domain/route-metrics';
import { canAddRoute, editingRoute, type TripPlan } from '../domain/trip-plan';
import { CATEGORY_LABELS, countryTooltip, DEFAULT_BRUSH } from './country-categories';
import { toMapLegs, toMapRouteStyle, toMapStops } from './map-stops';
import { locateCountry } from './map/locate-country';
import type { CountryDescriber, MapCountry } from './map/map-view-model';
import { WORLD_ATLAS_LOADER, type CountryShape } from './map/world-atlas';
import { planErrorMessage } from './planning-messages';
import { TRANSPORT_LABELS } from './transport-modes';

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

/** Tarjeta de una ruta en la barra de rutas (legacy `renderRouteVariantsBar`, l. 13470). */
export interface RouteCard {
  readonly id: RouteId;
  readonly name: string;
  readonly stops: number;
  readonly nights: number;
  readonly km: number;
  readonly editing: boolean;
  readonly agenda: boolean;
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
  private readonly setStopTransport = inject(SetStopTransport);
  private readonly setLegConnection = inject(SetLegConnection);
  private readonly createRouteCommand = inject(CreateRoute);
  private readonly renameRouteCommand = inject(RenameRoute);
  private readonly selectEditingRoute = inject(SelectEditingRoute);
  private readonly setAgendaRoute = inject(SetAgendaRoute);
  private readonly deleteRouteCommand = inject(DeleteRoute);
  private readonly updateRouteStyleCommand = inject(UpdateRouteStyle);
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
  /** Ajustes mientras se arrastra un control: el mapa los muestra antes de guardarlos. */
  private readonly styleDraft = signal<RouteStyle | null>(null);
  /** Cómo se dibujan las líneas (legacy `routeConfig` + `showRoutes`). */
  readonly routeStyle = computed(
    () => this.styleDraft() ?? this.plan()?.routeStyle ?? DEFAULT_ROUTE_STYLE,
  );
  readonly mapLegs = computed(() => toMapLegs(this.stops(), this.routeStyle()));
  readonly mapRouteStyle = computed(() => toMapRouteStyle(this.routeStyle()));
  readonly maxRoutes = MAX_ROUTES;
  /** Rutas del plan (RN-22). Sin plan todavía, el viaje tiene «Ruta 1» vacía, que se crea al editar. */
  readonly routes = computed<readonly RouteCard[]>(() => {
    const plan = this.plan();
    if (!plan) return [];
    return plan.routes.map((route: Route) => ({
      id: route.id,
      name: route.name,
      stops: route.stops.length,
      nights: routeNights(route),
      km: Math.round(routeDistanceKm(route)),
      editing: route.id === plan.editingRouteId,
      agenda: route.id === plan.agendaRouteId,
    }));
  });
  readonly editingRouteCard = computed(() => this.routes().find((r) => r.editing) ?? null);
  readonly canAddRoute = computed(() => {
    const plan = this.plan();
    return !plan || canAddRoute(plan);
  });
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

  /** Transporte del tramo que llega a la parada (RN-27): reconecta el tramo (RN-37). */
  setTransport(stop: Stop, mode: TransportMode): Promise<void> {
    if (mode === stop.transportFromPrev && stop.connectedFromPrev) return Promise.resolve();
    return this.run(
      (tripId) => this.setStopTransport.execute({ tripId, stopId: stop.id, mode }),
      () => `Tramo a ${stop.place.name}: ${TRANSPORT_LABELS[mode]}`,
    );
  }

  /** Corta o reconecta el tramo que llega a la parada (RN-29). */
  setConnection(stop: Stop, connected: boolean): Promise<void> {
    return this.run(
      (tripId) => this.setLegConnection.execute({ tripId, stopId: stop.id, connected }),
      () =>
        connected
          ? `Tramo a ${stop.place.name} reconectado`
          : `Tramo a ${stop.place.name} cortado: no suma km ni transporte`,
    );
  }

  /** Vuelve a añadir la ciudad al final de la ruta (legacy «Repetir», RN-26). */
  repeatStop(stop: Stop): Promise<void> {
    const paint = this.brush();
    return this.run(
      (tripId) =>
        this.addRouteStop.execute({ tripId, place: stop.place, paint, autoPaintCountry: null }),
      (added) => `${stop.place.name} añadida de nuevo (Parada #${added.position})`,
    );
  }

  // ------------------------------------------------------------ rutas

  /** Ruta vacía o copia de la ruta en edición (legacy `createTripRoute`). Pasa a editarse. */
  createRoute(mode: 'empty' | 'copy'): Promise<void> {
    const source = this.editingRouteCard()?.name ?? 'Ruta 1';
    return this.run(
      (tripId) => this.createRouteCommand.execute({ tripId, mode }),
      () => {
        const name = this.editingRouteCard()?.name ?? '';
        return mode === 'copy'
          ? `Creada «${name}» a partir de «${source}»`
          : `Creada «${name}»: añade paradas con el buscador`;
      },
    );
  }

  selectRoute(routeId: RouteId): Promise<void> {
    if (this.editingRouteCard()?.id === routeId) return Promise.resolve();
    return this.run(
      (tripId) => this.selectEditingRoute.execute({ tripId, routeId }),
      () => `Editando «${this.editingRouteCard()?.name ?? ''}»`,
    );
  }

  /** Renombra la ruta en edición (RN-23). Un nombre vacío no se guarda y la UI vuelve al anterior. */
  renameRoute(name: string): Promise<void> {
    const route = this.editingRouteCard();
    if (!route || name.trim() === route.name) return Promise.resolve();
    return this.run(
      (tripId) => this.renameRouteCommand.execute({ tripId, routeId: route.id, name }),
      () => `Ruta renombrada: «${this.editingRouteCard()?.name ?? ''}»`,
    );
  }

  /** La ruta en edición pasa a ser la de Reservas, Agenda y Balance (RN-24). */
  useForAgenda(): Promise<void> {
    const route = this.editingRouteCard();
    if (!route || route.agenda) return Promise.resolve();
    return this.run(
      (tripId) => this.setAgendaRoute.execute({ tripId, routeId: route.id }),
      () => `«${route.name}» es ahora la ruta de Reservas, Agenda y Balance`,
    );
  }

  /** Elimina la ruta en edición (RN-25). La confirmación la pide la pantalla (D-21). */
  deleteEditingRoute(): Promise<void> {
    const route = this.editingRouteCard();
    if (!route) return Promise.resolve();
    return this.run(
      (tripId) => this.deleteRouteCommand.execute({ tripId, routeId: route.id }),
      () => `«${route.name}» eliminada`,
    );
  }

  /**
   * Cambia cómo se dibujan las líneas (TV1-028, «Ajustar línea» y «Ver ruta»). Con `commit = false`
   * solo se previsualiza (arrastrar un deslizador); al soltarlo, se guarda en el plan.
   */
  updateRouteStyle(patch: Partial<RouteStyle>, commit = true): Promise<void> {
    const style = { ...this.routeStyle(), ...patch };
    this.styleDraft.set(style);
    if (!commit) return Promise.resolve();
    return this.run(
      (tripId) => this.updateRouteStyleCommand.execute({ tripId, style }),
      () => '',
    ).finally(() => this.styleDraft.set(null));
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

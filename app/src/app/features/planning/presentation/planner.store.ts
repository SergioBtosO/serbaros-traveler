import { computed, inject, Injectable, signal } from '@angular/core';
import { domainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { normalizeForComparison } from '@/shared/kernel/domain/text';
import { ToggleCountry } from '../application/toggle-country.use-case';
import { GetTripPlanQuery } from '../application/trip-plan.use-cases';
import { countryNameEs } from '../domain/country-names-es';
import {
  parseCountryKey,
  type CountryKey,
  type PaintedCountries,
  type PaintedCountry,
  type PaintStyle,
} from '../domain/painted-country';
import { CATEGORY_LABELS, countryTooltip, DEFAULT_BRUSH } from './country-categories';
import type { CountryDescriber, MapCountry } from './map/map-view-model';
import { WORLD_ATLAS_LOADER } from './map/world-atlas';
import { planErrorMessage } from './planning-messages';

/** País del atlas con su nombre en español, para la lista y el buscador. */
export interface PlannerCountry extends MapCountry {
  readonly nameEs: string;
  /** Nombres en español e inglés normalizados, para buscar sin tildes ni mayúsculas. */
  readonly search: string;
}

/** Total de países del atlas mientras no ha cargado (RN-32, legacy l. 7019). */
const ATLAS_TOTAL = 177;

/**
 * Estado del Planificador (TV1-027) con Signals. Solo invoca casos de uso: no conoce el almacenamiento.
 * Los cambios de pintura se encadenan, así dos clics seguidos no chocan al guardar (O2).
 */
@Injectable()
export class PlannerStore {
  private readonly getPlan = inject(GetTripPlanQuery);
  private readonly toggleCountry = inject(ToggleCountry);
  private readonly loadAtlas = inject(WORLD_ATLAS_LOADER);

  private tripId: TripId | null = null;
  private queue: Promise<void> = Promise.resolve();

  readonly painted = signal<PaintedCountries>({});
  readonly countries = signal<readonly PlannerCountry[]>([]);
  readonly brush = signal<PaintStyle>(DEFAULT_BRUSH);
  /** Último cambio, para la región `aria-live` (legacy `showToast`). */
  readonly announcement = signal('');
  readonly error = signal<string | null>(null);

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

  /** Abre el plan de un viaje. Sin plan (viaje recién creado), empieza sin países pintados. */
  async open(tripId: TripId): Promise<void> {
    this.tripId = tripId;
    this.error.set(null);
    this.announcement.set('');
    void this.loadCountries();
    try {
      const plan = await this.getPlan.execute(tripId);
      if (this.tripId === tripId) this.painted.set(plan?.paintedCountries ?? {});
    } catch {
      if (this.tripId === tripId) {
        this.painted.set({});
        this.error.set(planErrorMessage(domainError('PLAN_UNAVAILABLE', 'Sin plan legible')));
      }
    }
  }

  /** Pinta, recolorea o desmarca un país con el pincel actual (RN-31). */
  paint(country: MapCountry): Promise<void> {
    const run = this.queue.then(() => this.runPaint(country));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async runPaint(country: MapCountry): Promise<void> {
    const tripId = this.tripId;
    const key = parseCountryKey(country.key);
    if (!tripId || !key) return;
    const nameEs = countryNameEs(country.nameEn);
    const brush = this.brush();
    const result = await this.toggleCountry.execute({
      tripId,
      country: { key, nameEs, nameEn: country.nameEn },
      brush,
    });
    if (this.tripId !== tripId) return;
    if (!result.ok) {
      this.error.set(planErrorMessage(result.error));
      return;
    }
    this.error.set(null);
    this.painted.set(result.value.paintedCountries);
    const outcome = result.value.outcome;
    this.announcement.set(
      outcome === 'unpainted'
        ? `${nameEs} desmarcado`
        : `${nameEs} ${outcome === 'painted' ? 'pintado' : 'actualizado'} como ${CATEGORY_LABELS[brush.category]}`,
    );
  }

  private async loadCountries(): Promise<void> {
    if (this.countries().length) return;
    try {
      const shapes = await this.loadAtlas();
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

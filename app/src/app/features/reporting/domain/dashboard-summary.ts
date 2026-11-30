import type { Instant, LocalDate } from '@/shared/kernel/domain/time';

/**
 * Métricas de un viaje que necesita el dashboard. Son una proyección de lectura (D-05: Informes es
 * una proyección): las calculan trips, planning y finance y llegan por el puerto TripMetricsSource.
 * Importes en céntimos de euro (enteros), a la espera del VO Money de ADR-018 (S06).
 */
export interface TripMetrics {
  readonly id: string;
  readonly title: string;
  readonly startDate: LocalDate | null;
  readonly endDate: LocalDate | null;
  readonly updatedAt: Instant;
  readonly countryIds: readonly string[];
  readonly stops: number;
  readonly nights: number;
  readonly distanceKm: number;
  /** Integrantes registrados (sin las bajas). */
  readonly travelers: number;
  /** Rango de integrantes de la definición, para «Sin integrantes (2–8)» y «3 / 8 integrantes». */
  readonly membersMin: number;
  readonly membersMax: number;
  /** Personas efectivas (D-01: confirmados → registrados → mínimo), el «×N» de Grupo. */
  readonly effectivePeople: number;
  /** Moneda base del viaje (m5): la tarjeta muestra los importes en ella, como el legacy. */
  readonly currency: DisplayCurrency;
  readonly perPersonEurCents: number;
  readonly groupTotalEurCents: number;
  /**
   * Gasto real del viaje en céntimos de euro (D-03/D-14, con las tasas del viaje, D-48). Llega de
   * finance (`GetFinanceSummariesQuery`); hasta la fase 2 de S06 es 0.
   */
  readonly actualSpentEurCents: number;
}

/** Monedas en que se muestran importes (RN-04). */
export type DisplayCurrency = 'EUR' | 'USD' | 'COP';

/**
 * Tasas desde EUR de la tabla del legacy (`CURRENCY_RATES`, versión `legacy-2026-11`, ADR-018 y
 * domain-model §3). Solo para mostrar (`formatEurWithCurrency`); el puerto ExchangeRateProvider de
 * S06 las sustituirá.
 */
export const LEGACY_RATES_FROM_EUR: Readonly<Record<DisplayCurrency, number>> = {
  EUR: 1,
  USD: 1.08,
  COP: 4650,
};

/** Importe en unidades mayores de `currency` a partir de céntimos de euro (solo presentación). */
export const eurCentsIn = (cents: number, currency: DisplayCurrency): number =>
  (cents / 100) * LEGACY_RATES_FROM_EUR[currency];

/** Países del atlas 110m que usa el legacy cuando aún no tiene la geometría cargada (RN-32). */
export const WORLD_COUNTRIES_FALLBACK = 177;

/** Viajes recientes en Inicio: como máximo 4 (P02). */
export const RECENT_TRIPS_MAX = 4;

/** KPI globales de Dashboard · Inicio (P02). */
export interface DashboardSummary {
  readonly uniqueCountries: number;
  readonly worldPercent: number;
  readonly trips: number;
  readonly travelers: number;
  readonly stops: number;
  readonly nights: number;
  readonly distanceKm: number;
  readonly perPersonEurCents: number;
  readonly groupTotalEurCents: number;
  readonly recent: readonly TripMetrics[];
}

/**
 * Suma las métricas de todos los viajes, como `renderDashboard` del legacy: países únicos por su ID,
 * porcentaje del mundo redondeado y el resto como sumas. `trips` llega del más reciente al más antiguo.
 */
export function summarizeDashboard(
  trips: readonly TripMetrics[],
  worldCountries: number = WORLD_COUNTRIES_FALLBACK,
): DashboardSummary {
  const countries = new Set(trips.flatMap((trip) => trip.countryIds));
  const sum = (pick: (trip: TripMetrics) => number) =>
    trips.reduce((total, trip) => total + pick(trip), 0);
  return {
    uniqueCountries: countries.size,
    worldPercent: worldCountries > 0 ? Math.round((countries.size / worldCountries) * 100) : 0,
    trips: trips.length,
    travelers: sum((t) => t.travelers),
    stops: sum((t) => t.stops),
    nights: sum((t) => t.nights),
    distanceKm: sum((t) => t.distanceKm),
    perPersonEurCents: sum((t) => t.perPersonEurCents),
    groupTotalEurCents: sum((t) => t.groupTotalEurCents),
    recent: trips.slice(0, RECENT_TRIPS_MAX),
  };
}

/** Buscador de Mis viajes (P03): por título, sin distinguir mayúsculas ni tildes. */
export function filterTripsByTitle(
  trips: readonly TripMetrics[],
  query: string,
): readonly TripMetrics[] {
  const needle = fold(query.trim());
  return needle ? trips.filter((trip) => fold(trip.title).includes(needle)) : trips;
}

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es');
}

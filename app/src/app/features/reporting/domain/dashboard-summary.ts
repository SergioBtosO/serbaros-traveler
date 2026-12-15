import type { Currency } from '@/shared/kernel/domain/currency';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';

/**
 * Métricas de un viaje que necesita el dashboard. Son una proyección de lectura (D-05: Informes es
 * una proyección): las calculan trips, planning y finance y llegan por el puerto TripMetricsSource.
 * Importes en céntimos de euro (enteros); la conversión al mostrar usa `exchange-rates` en la UI.
 */
export interface TripCountryRef {
  readonly key: string;
  readonly nameEs: string;
}

export interface TripMetrics {
  readonly id: string;
  readonly title: string;
  readonly startDate: LocalDate | null;
  readonly endDate: LocalDate | null;
  readonly updatedAt: Instant;
  readonly countryIds: readonly string[];
  readonly countries?: readonly TripCountryRef[];
  readonly stops: number;
  readonly nights: number;
  readonly distanceKm: number;
  /** Integrantes registrados (sin las bajas). */
  readonly travelers: number;
  /** Primeros avatares (nombre, iniciales y color) de integrantes activos. */
  readonly travelerAvatars?: readonly {
    readonly name?: string;
    readonly initials: string;
    readonly color: string;
  }[];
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
   * finance (`GetFinanceSummariesQuery`).
   */
  readonly actualSpentEurCents: number;
  /** `true` si la ruta está aprobada en Reservas (`approved || routeApproved`). */
  readonly routeApproved?: boolean;
}

/** Monedas en que se muestran importes (RN-04, ADR-024). */
export type DisplayCurrency = Currency;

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

export type GlobalCountryStatus = 'visited' | 'planned';

export interface GlobalCountryStat {
  readonly key: string;
  readonly nameEs: string;
  readonly status: GlobalCountryStatus;
  readonly tripTitles: readonly string[];
}

export interface GlobalCountriesSummary {
  readonly visitedCount: number;
  readonly plannedCount: number;
  readonly totalCount: number;
  readonly worldPercent: number;
  readonly countries: readonly GlobalCountryStat[];
}

/**
 * Clasifica los países únicos de todos los viajes según su estado temporal:
 * - «Visitado»: en al menos un viaje terminado (`endDate < today`).
 * - «Por visitar»: en viajes pendientes o planificados (`endDate === null || endDate >= today`) sin viaje previo terminado.
 */
export function summarizeGlobalCountries(
  trips: readonly TripMetrics[],
  today: LocalDate,
  worldCountries: number = WORLD_COUNTRIES_FALLBACK,
): GlobalCountriesSummary {
  const byKey = new Map<
    string,
    { nameEs: string; hasVisited: boolean; hasPlanned: boolean; tripTitles: string[] }
  >();

  for (const trip of trips) {
    const finished = trip.endDate !== null && trip.endDate < today;
    const refs: readonly TripCountryRef[] =
      trip.countries ?? trip.countryIds.map((key) => ({ key, nameEs: key }));
    for (const ref of refs) {
      const entry = byKey.get(ref.key) ?? {
        nameEs: ref.nameEs || ref.key,
        hasVisited: false,
        hasPlanned: false,
        tripTitles: [],
      };
      if (finished) entry.hasVisited = true;
      else entry.hasPlanned = true;
      if (!entry.tripTitles.includes(trip.title)) entry.tripTitles.push(trip.title);
      byKey.set(ref.key, entry);
    }
  }

  const countries: GlobalCountryStat[] = [...byKey.entries()]
    .map(([key, info]) => ({
      key,
      nameEs: info.nameEs,
      status: (info.hasVisited ? 'visited' : 'planned') as GlobalCountryStatus,
      tripTitles: info.tripTitles,
    }))
    .sort((a, b) => a.nameEs.localeCompare(b.nameEs, 'es'));

  const visitedCount = countries.filter((c) => c.status === 'visited').length;
  const plannedCount = countries.length - visitedCount;
  return {
    visitedCount,
    plannedCount,
    totalCount: countries.length,
    worldPercent: worldCountries > 0 ? Math.round((visitedCount / worldCountries) * 100) : 0,
    countries,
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

/** Fila de Dashboard · Finanzas (P04): un viaje con su estimación y su gasto real, en céntimos de euro. */
export interface TripFinanceRow {
  readonly id: string;
  readonly title: string;
  readonly effectivePeople: number;
  readonly perPersonEurCents: number;
  readonly groupTotalEurCents: number;
  readonly actualSpentEurCents: number;
}

/** Dashboard · Finanzas (P04, legacy «Finanzas globales», L9369-9403). */
export interface FinancesSummary {
  /** Suma de las estimaciones por persona de todos los viajes (legacy «Por persona»). */
  readonly perPersonEurCents: number;
  /** Suma de los totales de grupo estimados (D-01: personas efectivas). */
  readonly groupTotalEurCents: number;
  /** Gasto real registrado en Balance (D-03/D-14, tasas del viaje D-48). Nuevo en V1. */
  readonly actualSpentEurCents: number;
  readonly rows: readonly TripFinanceRow[];
}

/** Suma estimaciones y gasto real de todos los viajes, en el orden recibido. */
export function summarizeFinances(trips: readonly TripMetrics[]): FinancesSummary {
  const rows = trips.map((t) => ({
    id: t.id,
    title: t.title,
    effectivePeople: t.effectivePeople,
    perPersonEurCents: t.perPersonEurCents,
    groupTotalEurCents: t.groupTotalEurCents,
    actualSpentEurCents: t.actualSpentEurCents,
  }));
  const sum = (pick: (row: TripFinanceRow) => number) =>
    rows.reduce((total, row) => total + pick(row), 0);
  return {
    perPersonEurCents: sum((r) => r.perPersonEurCents),
    groupTotalEurCents: sum((r) => r.groupTotalEurCents),
    actualSpentEurCents: sum((r) => r.actualSpentEurCents),
    rows,
  };
}

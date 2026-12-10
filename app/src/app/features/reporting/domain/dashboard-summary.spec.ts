import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import {
  filterTripsByTitle,
  summarizeDashboard,
  summarizeFinances,
  summarizeGlobalCountries,
  type TripMetrics,
} from './dashboard-summary';

function trip(overrides: Partial<TripMetrics>): TripMetrics {
  return {
    id: 't',
    title: 'Viaje',
    startDate: '2026-12-01' as LocalDate,
    endDate: '2026-12-10' as LocalDate,
    updatedAt: '2026-11-25T10:00:00.000Z' as Instant,
    countryIds: [],
    stops: 0,
    nights: 0,
    distanceKm: 0,
    travelers: 0,
    membersMin: 2,
    membersMax: 8,
    effectivePeople: 2,
    currency: 'EUR',
    perPersonEurCents: 0,
    groupTotalEurCents: 0,
    actualSpentEurCents: 0,
    ...overrides,
  };
}

describe('summarizeDashboard (P02)', () => {
  it('sin viajes todo es 0 y no hay recientes', () => {
    expect(summarizeDashboard([])).toEqual({
      uniqueCountries: 0,
      worldPercent: 0,
      trips: 0,
      travelers: 0,
      stops: 0,
      nights: 0,
      distanceKm: 0,
      perPersonEurCents: 0,
      groupTotalEurCents: 0,
      recent: [],
    });
  });

  it('suma las métricas y cuenta cada país una sola vez', () => {
    const summary = summarizeDashboard([
      trip({
        id: 'a',
        countryIds: ['724', '250'],
        stops: 3,
        nights: 7,
        distanceKm: 1200,
        travelers: 4,
        perPersonEurCents: 50_000,
        groupTotalEurCents: 200_000,
      }),
      trip({
        id: 'b',
        countryIds: ['250', '380'],
        stops: 2,
        nights: 3,
        distanceKm: 300,
        travelers: 2,
        perPersonEurCents: 10_050,
        groupTotalEurCents: 20_100,
      }),
    ]);
    expect(summary).toMatchObject({
      uniqueCountries: 3,
      trips: 2,
      travelers: 6,
      stops: 5,
      nights: 10,
      distanceKm: 1500,
      perPersonEurCents: 60_050,
      groupTotalEurCents: 220_100,
    });
  });

  it('redondea el porcentaje del mundo sobre los países del atlas (177 por defecto)', () => {
    const countries = Array.from({ length: 9 }, (_, i) => String(i));
    expect(summarizeDashboard([trip({ countryIds: countries })]).worldPercent).toBe(5);
    expect(summarizeDashboard([trip({ countryIds: countries })], 0).worldPercent).toBe(0);
  });

  it('muestra como recientes los 4 primeros viajes', () => {
    const trips = ['1', '2', '3', '4', '5'].map((id) => trip({ id }));
    expect(summarizeDashboard(trips).recent.map((t) => t.id)).toEqual(['1', '2', '3', '4']);
  });
});

describe('filterTripsByTitle (P03)', () => {
  const trips = [
    trip({ id: 'a', title: 'Eurotrip Ámsterdam' }),
    trip({ id: 'b', title: 'Costa Rica' }),
  ];

  it('sin texto devuelve todos', () => {
    expect(filterTripsByTitle(trips, '  ')).toEqual(trips);
  });

  it('no distingue mayúsculas ni tildes', () => {
    expect(filterTripsByTitle(trips, 'amster').map((t) => t.id)).toEqual(['a']);
    expect(filterTripsByTitle(trips, 'COSTA').map((t) => t.id)).toEqual(['b']);
  });

  it('sin coincidencias devuelve una lista vacía', () => {
    expect(filterTripsByTitle(trips, 'Japón')).toEqual([]);
  });
});

describe('summarizeFinances (P04)', () => {
  it('sin viajes no hay filas y los totales son 0', () => {
    expect(summarizeFinances([])).toEqual({
      perPersonEurCents: 0,
      groupTotalEurCents: 0,
      actualSpentEurCents: 0,
      rows: [],
    });
  });

  it('suma estimación por persona, total del grupo y gasto real, con una fila por viaje', () => {
    const summary = summarizeFinances([
      trip({
        id: 'a',
        title: 'A',
        perPersonEurCents: 10000,
        groupTotalEurCents: 30000,
        effectivePeople: 3,
        actualSpentEurCents: 12550,
      }),
      trip({
        id: 'b',
        title: 'B',
        perPersonEurCents: 5000,
        groupTotalEurCents: 10000,
        actualSpentEurCents: 0,
      }),
    ]);
    expect(summary).toMatchObject({
      perPersonEurCents: 15000,
      groupTotalEurCents: 40000,
      actualSpentEurCents: 12550,
    });
    expect(summary.rows).toEqual([
      {
        id: 'a',
        title: 'A',
        effectivePeople: 3,
        perPersonEurCents: 10000,
        groupTotalEurCents: 30000,
        actualSpentEurCents: 12550,
      },
      {
        id: 'b',
        title: 'B',
        effectivePeople: 2,
        perPersonEurCents: 5000,
        groupTotalEurCents: 10000,
        actualSpentEurCents: 0,
      },
    ]);
  });
});

describe('summarizeGlobalCountries (Estadísticas)', () => {
  it('clasifica países de viajes terminados como visitados y pendientes como por visitar', () => {
    const today = '2026-12-07' as LocalDate;
    const finished = trip({
      id: 'past',
      title: 'Japón 2025',
      endDate: '2025-10-20' as LocalDate,
      countries: [
        { key: '392', nameEs: 'Japón' },
        { key: '724', nameEs: 'España' },
      ],
    });
    const planned = trip({
      id: 'next',
      title: 'Italia 2027',
      endDate: '2027-05-10' as LocalDate,
      countries: [
        { key: '380', nameEs: 'Italia' },
        { key: '724', nameEs: 'España' },
      ],
    });
    const result = summarizeGlobalCountries([finished, planned], today);
    expect(result.visitedCount).toBe(2);
    expect(result.plannedCount).toBe(1);
    expect(result.totalCount).toBe(3);
    expect(result.countries.find((c) => c.key === '724')?.status).toBe('visited');
    expect(result.countries.find((c) => c.key === '380')?.status).toBe('planned');
  });
});

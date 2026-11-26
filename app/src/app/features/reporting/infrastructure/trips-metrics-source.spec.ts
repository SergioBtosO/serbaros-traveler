import { Injector } from '@angular/core';
import { GetPlanSummariesQuery, type TripPlanSummary } from '@/features/planning/public-api';
import { ListTripsQuery, type Trip } from '@/features/trips/public-api';
import { TripsMetricsSource } from './trips-metrics-source';

const T1 = '00000000-0000-4000-8000-000000010001';
const T2 = '00000000-0000-4000-8000-000000010002';

/** Viaje mínimo con la forma de la public-api de trips (sin importar su dominio ni su testing). */
const trip = (id: string, statuses: string[], currency = 'EUR'): Trip =>
  ({
    id,
    definition: {
      title: `Viaje ${id.slice(-1)}`,
      dates: { start: '2026-12-09', end: '2026-12-16' },
      membersMin: 2,
      membersMax: 8,
      baseCurrency: currency,
      budgetGoal: null,
      cover: null,
    },
    members: statuses.map((status, i) => ({ id: `m${i}`, status, livesIn: null })),
    origins: [],
    groups: [],
    meta: {
      createdAt: '2026-11-25T10:00:00.000Z',
      updatedAt: '2026-11-25T10:00:00.000Z',
      version: 1,
    },
  }) as unknown as Trip;

function source(trips: Trip[], summaries: TripPlanSummary[]) {
  return Injector.create({
    providers: [
      { provide: ListTripsQuery, useValue: { execute: async () => trips } },
      { provide: GetPlanSummariesQuery, useValue: { execute: async () => summaries } },
      { provide: TripsMetricsSource, useClass: TripsMetricsSource },
    ],
  }).get(TripsMetricsSource);
}

describe('TripsMetricsSource (ACL de reporting sobre trips y planning)', () => {
  it('combina la definición del viaje con el resumen de su plan (m5)', async () => {
    const summary = {
      tripId: T1,
      countryKeys: ['392', '410'],
      stops: 3,
      nights: 4,
      distanceKm: 1180,
    } as unknown as TripPlanSummary;
    const [metrics] = await source(
      [trip(T1, ['confirmed', 'pending', 'inactive'], 'USD')],
      [summary],
    ).list();
    expect(metrics).toMatchObject({
      id: T1,
      title: 'Viaje 1',
      countryIds: ['392', '410'],
      stops: 3,
      nights: 4,
      distanceKm: 1180,
      travelers: 2,
      membersMin: 2,
      membersMax: 8,
      effectivePeople: 1,
      currency: 'USD',
      perPersonEurCents: 0,
    });
  });

  it('un viaje sin plan todavía sale con ceros', async () => {
    const [metrics] = await source([trip(T2, [])], []).list();
    expect(metrics).toMatchObject({ countryIds: [], stops: 0, nights: 0, distanceKm: 0 });
    expect(metrics?.effectivePeople).toBe(2); // sin integrantes, el mínimo (D-01)
  });
});

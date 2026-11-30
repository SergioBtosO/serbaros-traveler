import { Injector } from '@angular/core';
import { GetFinanceSummariesQuery, type FinanceSummary } from '@/features/finance/public-api';
import { GetPlanSummariesQuery, type TripPlanSummary } from '@/features/planning/public-api';
import { ListTripSummariesQuery, type TripSummary } from '@/features/trips/public-api';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { TripsMetricsSource } from './trips-metrics-source';

const T1 = '00000000-0000-4000-8000-000000010001' as TripId;
const T2 = '00000000-0000-4000-8000-000000010002' as TripId;

const summary = (
  id: TripId,
  activeMembers: number,
  effectivePeople: number,
  baseCurrency: Currency = 'EUR',
): TripSummary => ({
  id,
  title: `Viaje ${id.slice(-1)}`,
  startDate: '2026-12-09' as LocalDate,
  endDate: '2026-12-16' as LocalDate,
  updatedAt: '2026-11-25T10:00:00.000Z' as Instant,
  baseCurrency,
  membersMin: 2,
  membersMax: 8,
  activeMembers,
  effectivePeople,
  hasOrigins: false,
  membersWithoutOrigin: 0,
  unconfirmedMembers: 0,
});

function source(
  trips: TripSummary[],
  summaries: TripPlanSummary[],
  finances: FinanceSummary[] = [],
) {
  return Injector.create({
    providers: [
      { provide: ListTripSummariesQuery, useValue: { execute: async () => trips } },
      { provide: GetPlanSummariesQuery, useValue: { execute: async () => summaries } },
      { provide: GetFinanceSummariesQuery, useValue: { execute: async () => finances } },
      { provide: TripsMetricsSource, useClass: TripsMetricsSource },
    ],
  }).get(TripsMetricsSource);
}

describe('TripsMetricsSource (ACL de reporting sobre trips y planning, m10)', () => {
  it('combina TripSummary con el resumen de su plan (m5, m10)', async () => {
    const planSummary = {
      tripId: T1,
      countryKeys: ['392', '410'],
      stops: 3,
      nights: 4,
      distanceKm: 1180,
      perPersonEstimateEur: { amountMinor: 65000, currency: 'EUR' },
    } satisfies TripPlanSummary;
    const [metrics] = await source([summary(T1, 2, 1, 'USD')], [planSummary]).list();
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
      // TV1-030: 650 € por persona × 1 persona efectiva (D-01).
      perPersonEurCents: 65000,
      groupTotalEurCents: 65000,
    });
  });

  it('el estimado del grupo usa las personas efectivas, no los registrados (D-01, PER-01)', async () => {
    const planSummary: TripPlanSummary = {
      tripId: T1,
      countryKeys: [],
      stops: 1,
      nights: 2,
      distanceKm: 0,
      perPersonEstimateEur: { amountMinor: 10000, currency: 'EUR' },
    };
    const [metrics] = await source([summary(T1, 3, 3)], [planSummary]).list();
    expect(metrics).toMatchObject({ perPersonEurCents: 10000, groupTotalEurCents: 30000 });
  });

  it('un viaje sin plan todavía sale con ceros', async () => {
    const [metrics] = await source([summary(T2, 0, 2)], []).list();
    expect(metrics).toMatchObject({
      countryIds: [],
      stops: 0,
      nights: 0,
      distanceKm: 0,
      perPersonEurCents: 0,
      groupTotalEurCents: 0,
      actualSpentEurCents: 0,
    });
    expect(metrics?.effectivePeople).toBe(2);
  });

  it('el gasto real llega de finance en céntimos de euro (arranque de S06)', async () => {
    const eur = (amountMinor: number) => ({ amountMinor, currency: 'EUR' as const });
    const [metrics] = await source(
      [summary(T1, 2, 2)],
      [],
      [{ tripId: T1, actualSpentEur: eur(12_345), pendingToSettleEur: eur(0), payments: 0 }],
    ).list();
    expect(metrics?.actualSpentEurCents).toBe(12_345);
  });
});

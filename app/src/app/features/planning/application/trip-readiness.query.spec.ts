import { UNDEFINED_DATES } from '@/shared/kernel/domain/date-range';
import type { LocalDate } from '@/shared/kernel/domain/time';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { FixedRateCatalog } from '../testing/fixed-rate-catalog';
import { InMemoryTripPlanRepository } from '../testing/in-memory-trip-plan-repository';
import { StubPlanTripReader } from '../testing/stub-plan-trip-reader';
import { planTripId, samplePlan } from '../testing/trip-plan-fixtures';
import type { TripOverview } from './plan-trip-reader';
import { GetTripReadinessQuery } from './trip-readiness.query';

const OVERVIEW: TripOverview = {
  dates: { start: '2026-12-09' as LocalDate, end: '2026-12-16' as LocalDate },
  membersMin: 2,
  membersMax: 8,
  baseCurrency: 'EUR',
  goal: null,
  confirmed: 1,
  registered: 3,
};

function query(overview: TripOverview | null, withPlan = true) {
  const tripId = planTripId(1);
  return new GetTripReadinessQuery(
    new InMemoryTripPlanRepository(withPlan ? [samplePlan(1)] : []),
    new StubPlanTripReader(
      new Map(),
      new Map(),
      overview ? new Map([[tripId, overview]]) : new Map(),
    ),
    new FixedRateCatalog(),
    // FixedClock: hoy, 25-nov-2026.
    new FixedClock('2026-11-25T10:00:00.000Z'),
  ).execute(tripId);
}

describe('GetTripReadinessQuery (P08, RN-08, RN-09)', () => {
  it('resume la ruta de agenda, su estimado y la preparación, con la cuenta regresiva', async () => {
    const view = (await query(OVERVIEW))!;
    expect(view.time).toEqual({ kind: 'upcoming', daysLeft: 14 });
    // Tokio → Kioto → Seúl: 3 paradas, 4 noches, 2 tramos y 650 € por persona.
    expect(view.route).toMatchObject({ name: 'Ruta 1', stops: 3, nights: 4, legs: 2 });
    expect(view.perPerson).toEqual({ amountMinor: 65000, currency: 'EUR' });
    expect(view.readiness).toEqual({ route: true, budget: true, members: true, ready: 3 });
  });

  it('sin plan ni confirmados ni fechas: 0 / 3 y «Fechas por definir»', async () => {
    const view = (await query({ ...OVERVIEW, dates: UNDEFINED_DATES, confirmed: 0 }, false))!;
    expect(view.time).toEqual({ kind: 'undefined' });
    expect(view.route).toBeNull();
    expect(view.perPerson).toBeNull();
    expect(view.readiness.ready).toBe(0);
  });

  it('si el viaje no existe, null', async () => {
    expect(await query(null)).toBeNull();
  });
});

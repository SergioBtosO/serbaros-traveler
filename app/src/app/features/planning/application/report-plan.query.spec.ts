import type { Instant } from '@/shared/kernel/domain/time';
import { createRoute } from '../domain/trip-plan';
import { FixedRateCatalog } from '../testing/fixed-rate-catalog';
import { InMemoryTripPlanRepository } from '../testing/in-memory-trip-plan-repository';
import { planTripId, routeId, samplePlan, stopId } from '../testing/trip-plan-fixtures';
import { GetAgendaRoutePlanQuery } from './agenda-route-plan.query';
import { GetReportPlanQuery } from './report-plan.query';
import { GetTripPlanQuery } from './trip-plan.use-cases';

const eur = (amount: number) => ({ amountMinor: amount * 100, currency: 'EUR' });

function queryFor(repo: InMemoryTripPlanRepository) {
  return new GetReportPlanQuery(
    new GetTripPlanQuery(repo),
    new GetAgendaRoutePlanQuery(repo, new FixedRateCatalog()),
  );
}

describe('GetReportPlanQuery (S06, TV1-037)', () => {
  it('proyecta la ruta de agenda con su estimación, los km y los países pintados', async () => {
    const report = await queryFor(new InMemoryTripPlanRepository([samplePlan(1)])).execute(
      planTripId(1),
    );
    expect(report).toMatchObject({
      tripId: planTripId(1),
      currency: 'EUR',
      budgetTier: 'mid',
      routeId: routeId(10),
      routeName: 'Ruta 1',
      nights: 4,
      connectedLegs: 2,
    });
    expect(report!.distanceKm).toBeGreaterThan(1000);
    expect(report!.stops.map((s) => [s.id, s.nights, s.foodDays, s.leg])).toEqual([
      [stopId(10), 0, 0, null],
      [stopId(11), 2, 2, eur(50)],
      [stopId(12), 2, 3, eur(50)],
    ]);
    expect(report!.stops[0]!.legKm).toBeNull();
    expect(report!.stops[1]!.legKm).toBeGreaterThan(300);
    expect(report!.stops[2]).toMatchObject({ lodging: eur(200), food: eur(90) });
    // Ordenados por nombre en español.
    expect(report!.paintedCountries.map((c) => c.nameEs)).toEqual(['Seúl', 'Tokio']);
  });

  it('usa la ruta de agenda aunque se edite otra (D-49)', async () => {
    const created = createRoute(samplePlan(1), {
      id: routeId(99),
      createdAt: '2026-11-30T10:00:00.000Z' as Instant,
    });
    if (!created.ok) throw new Error(created.error.code);
    expect(created.value.editingRouteId).toBe(routeId(99));
    const report = await queryFor(new InMemoryTripPlanRepository([created.value])).execute(
      planTripId(1),
    );
    expect(report!.routeId).toBe(routeId(10));
    expect(report!.stops).toHaveLength(3);
  });

  it('un viaje sin plan devuelve null', async () => {
    expect(await queryFor(new InMemoryTripPlanRepository([])).execute(planTripId(9))).toBeNull();
  });
});

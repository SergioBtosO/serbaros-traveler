import { FixedRateCatalog } from '../testing/fixed-rate-catalog';
import { InMemoryTripPlanRepository } from '../testing/in-memory-trip-plan-repository';
import { planTripId, routeId, samplePlan, stopId } from '../testing/trip-plan-fixtures';
import { GetAgendaRoutePlanQuery } from './agenda-route-plan.query';
import { budgetOf } from './budget.use-cases';

const eur = (amount: number) => ({ amountMinor: amount * 100, currency: 'EUR' });

describe('GetAgendaRoutePlanQuery (arranque de S05)', () => {
  it('devuelve la ruta de agenda con noches, tramos y estimación por persona de cada parada', async () => {
    const catalog = new FixedRateCatalog();
    const query = new GetAgendaRoutePlanQuery(
      new InMemoryTripPlanRepository([samplePlan(1)]),
      catalog,
    );
    const plan = await query.execute(planTripId(1));
    expect(plan).toMatchObject({ tripId: planTripId(1), routeId: routeId(10), currency: 'EUR' });
    expect(plan!.stops.map((s) => [s.id, s.nights, s.legPerPerson])).toEqual([
      [stopId(10), 0, null],
      [stopId(11), 2, eur(50)],
      [stopId(12), 2, eur(50)],
    ]);
    expect(plan!.stops[1]).toMatchObject({ lodgingPerPerson: eur(200), foodPerPerson: eur(60) });

    // Mismas reglas que la subpestaña Presupuesto.
    const estimate = budgetOf(samplePlan(1), catalog).estimate;
    const total = plan!.stops.reduce(
      (sum, s) =>
        sum +
        s.lodgingPerPerson.amountMinor +
        s.foodPerPerson.amountMinor +
        (s.legPerPerson?.amountMinor ?? 0),
      0,
    );
    expect(total).toBe(estimate.perPerson.amountMinor);
  });

  it('un viaje sin plan devuelve null', async () => {
    const query = new GetAgendaRoutePlanQuery(
      new InMemoryTripPlanRepository([]),
      new FixedRateCatalog(),
    );
    expect(await query.execute(planTripId(9))).toBeNull();
  });
});

import type { Currency } from '@/shared/kernel/domain/currency';
import type { Money } from '@/shared/kernel/domain/money';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import type { BudgetTier } from '../domain/plan-settings';
import { editingRoute } from '../domain/trip-plan';
import { FixedRateCatalog } from '../testing/fixed-rate-catalog';
import { InMemoryTripPlanRepository } from '../testing/in-memory-trip-plan-repository';
import { StubPlanTripReader } from '../testing/stub-plan-trip-reader';
import { planTripId, samplePlan, stopId } from '../testing/trip-plan-fixtures';
import {
  budgetOf,
  GetBudgetContextQuery,
  ResetCustomRates,
  SetBudgetGoal,
  SetBudgetSettings,
  SetCustomRate,
  SetFreeStays,
} from './budget.use-cases';
import { PlanEditor } from './plan-editor';

const eur = (amount: number): Money => ({ amountMinor: amount * 100, currency: 'EUR' });
const cop = (amount: number): Money => ({ amountMinor: amount * 100, currency: 'COP' });

function setup() {
  const plans = new InMemoryTripPlanRepository([samplePlan(1)]);
  const editor = new PlanEditor(
    plans,
    new StubPlanTripReader(new Map([[planTripId(1), 'EUR' as Currency]])),
    new SequentialIdGenerator(),
    new FixedClock(),
  );
  return {
    plans,
    catalog: new FixedRateCatalog(),
    settings: new SetBudgetSettings(editor),
    rate: new SetCustomRate(editor),
    reset: new ResetCustomRates(editor),
    free: new SetFreeStays(editor),
    plan: async () => (await plans.get(planTripId(1)))!,
  };
}

describe('Presupuesto del Planificador (TV1-030)', () => {
  it('budgetOf estima la ruta en edición con el estilo y la versión del catálogo', async () => {
    const { plan, catalog } = setup();
    // Tokio (0 n) → Kioto (2 n) → Seúl (2 n): 4 noches, 5 días de comida y 2 tramos.
    const budget = budgetOf(await plan(), catalog);
    expect(budget).toMatchObject({ tier: 'mid', ratesVersion: 'prueba-1' });
    expect(budget.estimate).toMatchObject({ totalNights: 4, days: 5, legs: 2 });
    expect(budget.estimate.perPerson).toEqual(eur(400 + 150 + 100));
  });

  it('SetBudgetSettings cambia el estilo y la moneda (RN-33, RN-04)', async () => {
    const { settings, plan, catalog } = setup();
    const result = await settings.execute({
      tripId: planTripId(1),
      tier: 'comfort',
      displayCurrency: 'USD',
    });
    expect(result.ok).toBe(true);
    const saved = await plan();
    expect(saved.budget).toEqual({ tier: 'comfort', displayCurrency: 'USD' });
    expect(budgetOf(saved, catalog).estimate.currency).toBe('USD');
    // 4 × 200 + 5 × 30 + 2 × 100 = 1150 € → 1242 $ con la tabla legacy-2026-11.
    expect(budgetOf(saved, catalog).estimate.perPerson).toEqual({
      amountMinor: 124200,
      currency: 'USD',
    });

    const invalid = await settings.execute({
      tripId: planTripId(1),
      tier: 'lujo' as BudgetTier,
      displayCurrency: 'EUR',
    });
    expect(!invalid.ok && invalid.error.code).toBe('BUDGET_TIER_INVALID');
  });

  it('SetCustomRate guarda la tarifa en la moneda en que se escribe y conserva las demás (D-13)', async () => {
    const { rate, plan } = setup();
    const tripId = planTripId(1);
    const kyoto = stopId(11);

    await rate.execute({ tripId, stopId: kyoto, kind: 'lodging', rate: cop(200000) });
    await rate.execute({ tripId, stopId: kyoto, kind: 'leg', rate: eur(80) });
    let stop = editingRoute(await plan()).stops.find((s) => s.id === kyoto)!;
    expect(stop.customRates).toEqual({ lodging: cop(200000), leg: eur(80) });

    // `null` quita solo esa tarifa y vuelve a la orientativa.
    await rate.execute({ tripId, stopId: kyoto, kind: 'lodging', rate: null });
    stop = editingRoute(await plan()).stops.find((s) => s.id === kyoto)!;
    expect(stop.customRates).toEqual({ leg: eur(80) });

    const negative = await rate.execute({ tripId, stopId: kyoto, kind: 'food', rate: eur(-1) });
    expect(!negative.ok && negative.error.code).toBe('CUSTOM_RATE_INVALID');
  });

  it('las tarifas personalizadas entran en el estimado, y ResetCustomRates las quita todas', async () => {
    const { rate, reset, plan, catalog } = setup();
    const tripId = planTripId(1);
    await rate.execute({ tripId, stopId: stopId(11), kind: 'lodging', rate: eur(60) });
    await rate.execute({ tripId, stopId: stopId(12), kind: 'leg', rate: eur(10) });
    // Kioto 2 × 60 + Seúl 2 × 100, comida 5 × 30, tramos 50 + 10.
    expect(budgetOf(await plan(), catalog).estimate.perPerson).toEqual(eur(120 + 200 + 150 + 60));

    const result = await reset.execute({ tripId });
    expect(result.ok).toBe(true);
    expect(
      editingRoute(await plan()).stops.every((s) => Object.keys(s.customRates).length === 0),
    ).toBe(true);
    expect(budgetOf(await plan(), catalog).estimate.perPerson).toEqual(eur(650));
  });

  it('con el viaje: total del grupo con las personas efectivas y avance de la meta (D-01, RN-06)', async () => {
    const { plan, catalog } = setup();
    const context = {
      headcount: { count: 3, basis: 'confirmed' as const },
      goal: { scope: 'group' as const, amount: { amountMinor: 324000, currency: 'USD' as const } },
    };
    const budget = budgetOf(await plan(), catalog, context);
    // 650 € × 3 = 1950 €; la meta de 3240 $ son 3000 € → 65 %, disponibles 1050 €.
    expect(budget.group).toEqual({ headcount: context.headcount, total: eur(1950) });
    expect(budget.goal).toMatchObject({
      scope: 'group',
      headcount: 3,
      actual: eur(1950),
      target: eur(3000),
      percent: 65,
      remaining: eur(1050),
      level: 'within',
    });

    expect(budgetOf(await plan(), catalog, { ...context, goal: null }).goal).toBeNull();
    expect(budgetOf(await plan(), catalog)).toMatchObject({ group: null, goal: null });
  });

  it('GetBudgetContextQuery lee el contexto del viaje por el puerto', async () => {
    const context = { headcount: { count: 2, basis: 'minimum' as const }, goal: null };
    const query = new GetBudgetContextQuery(
      new StubPlanTripReader(new Map(), new Map([[planTripId(1), context]])),
    );
    expect(await query.execute(planTripId(1))).toEqual(context);
    expect(await query.execute(planTripId(9))).toBeNull();
  });

  it('SetFreeStays marca «Casa 0 €» en bloque, lo conserva al cambiar de estilo y lo quita', async () => {
    const { free, rate, settings, plan, catalog } = setup();
    const tripId = planTripId(1);
    await rate.execute({ tripId, stopId: stopId(11), kind: 'food', rate: eur(20) });
    const marked = await free.execute({ tripId, stopIds: [stopId(11), stopId(12)], free: true });
    expect(marked.ok).toBe(true);
    const stops = editingRoute(await plan()).stops;
    expect(stops.find((s) => s.id === stopId(11))!.customRates).toEqual({
      food: eur(20),
      lodging: eur(0),
    });

    // Confort sube las tablas, pero el hospedaje gratuito sigue en 0.
    await settings.execute({ tripId, tier: 'comfort', displayCurrency: 'EUR' });
    const estimate = budgetOf(await plan(), catalog).estimate;
    expect(estimate.lodging).toEqual(eur(0));
    expect(estimate.freeNights).toBe(4);
    expect(estimate.stops.map((s) => s.freeStay)).toEqual([false, true, true]);
    // Kioto: 2 noches gratis + 2 días × 20 + tramo en Confort 100.
    expect(estimate.stops[1].subtotal).toEqual(eur(40 + 100));

    await free.execute({ tripId, stopIds: [stopId(11)], free: false });
    const after = editingRoute(await plan()).stops.find((s) => s.id === stopId(11))!;
    expect(after.customRates).toEqual({ food: eur(20) });
    expect(budgetOf(await plan(), catalog).estimate.lodging).toEqual(eur(400));
  });

  it('SetBudgetGoal cambia el importe de la meta por el puerto y conserva su alcance', async () => {
    const reader = new StubPlanTripReader(
      new Map(),
      new Map([
        [
          planTripId(1),
          {
            headcount: { count: 2, basis: 'minimum' as const },
            goal: { scope: 'group' as const, amount: eur(900) },
          },
        ],
      ]),
    );
    const goal = new SetBudgetGoal(reader);
    expect((await goal.execute({ tripId: planTripId(1), amount: eur(1200) })).ok).toBe(true);
    expect((await reader.budgetContext(planTripId(1)))?.goal).toEqual({
      scope: 'group',
      amount: eur(1200),
    });
    await goal.execute({ tripId: planTripId(1), amount: null });
    expect((await reader.budgetContext(planTripId(1)))?.goal).toBeNull();
    expect((await goal.execute({ tripId: planTripId(9), amount: eur(1) })).ok).toBe(false);
  });
});

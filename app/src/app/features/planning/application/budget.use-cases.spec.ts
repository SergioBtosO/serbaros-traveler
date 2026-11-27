import type { Currency } from '@/shared/kernel/domain/currency';
import type { Money } from '@/shared/kernel/domain/money';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import type { LegRates, StopRates } from '../domain/budget-estimate';
import type { BudgetTier } from '../domain/plan-settings';
import type { Place } from '../domain/stop';
import { editingRoute } from '../domain/trip-plan';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import { InMemoryTripPlanRepository } from '../testing/in-memory-trip-plan-repository';
import { StubPlanTripReader } from '../testing/stub-plan-trip-reader';
import { planTripId, samplePlan, stopId } from '../testing/trip-plan-fixtures';
import { budgetOf, ResetCustomRates, SetBudgetSettings, SetCustomRate } from './budget.use-cases';
import { PlanEditor } from './plan-editor';
import { TravelRateCatalog } from './travel-rate-catalog';

const eur = (amount: number): Money => ({ amountMinor: amount * 100, currency: 'EUR' });
const cop = (amount: number): Money => ({ amountMinor: amount * 100, currency: 'COP' });

/** Catálogo fijo: 100 €/noche y 30 €/día; cada tramo cuesta 50 € en Estándar y el doble en Confort. */
class FixedRateCatalog extends TravelRateCatalog {
  readonly version = 'prueba-1';
  stopRates(_place: Place, tier: BudgetTier): StopRates {
    return { lodging: eur(tier === 'comfort' ? 200 : 100), food: eur(30), note: null };
  }
  legRates(_from: Place, _to: Place, _mode: TransportMode, tier: BudgetTier): LegRates {
    return { cost: eur(tier === 'comfort' ? 100 : 50), km: 400, description: 'Tramo' };
  }
}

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
});

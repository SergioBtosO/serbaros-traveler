import { TestBed } from '@angular/core/testing';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { Money } from '@/shared/kernel/domain/money';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import {
  GetBudgetContextQuery,
  ResetCustomRates,
  SetBudgetGoal,
  SetBudgetSettings,
  SetCustomRate,
  SetFreeStays,
} from '../../application/budget.use-cases';
import { PlanEditor } from '../../application/plan-editor';
import { TravelRateCatalog } from '../../application/travel-rate-catalog';
import { GetTripPlanQuery } from '../../application/trip-plan.use-cases';
import type { LegRates, StopRates } from '../../domain/budget-estimate';
import { editingRoute, removeStop } from '../../domain/trip-plan';
import { InMemoryTripPlanRepository } from '../../testing/in-memory-trip-plan-repository';
import { StubPlanTripReader } from '../../testing/stub-plan-trip-reader';
import { planTripId, samplePlan } from '../../testing/trip-plan-fixtures';
import { BudgetStore } from './budget.store';

const eur = (amount: number): Money => ({ amountMinor: amount * 100, currency: 'EUR' });

class FixedRateCatalog extends TravelRateCatalog {
  readonly version = 'prueba-1';
  stopRates(): StopRates {
    return { lodging: eur(100), food: eur(30), note: null };
  }
  legRates(): LegRates {
    return { cost: eur(50), km: 370, description: 'Tren' };
  }
}

async function setup() {
  const plan = samplePlan(1);
  const tripId = planTripId(1);
  const plans = new InMemoryTripPlanRepository([plan]);
  const reader = new StubPlanTripReader(new Map([[tripId, 'EUR' as Currency]]), new Map());
  const editor = new PlanEditor(plans, reader, new SequentialIdGenerator(), new FixedClock());
  TestBed.configureTestingModule({
    providers: [
      BudgetStore,
      { provide: PlanEditor, useValue: editor },
      { provide: GetTripPlanQuery, useValue: new GetTripPlanQuery(plans, editor) },
      { provide: GetBudgetContextQuery, useValue: new GetBudgetContextQuery(reader) },
      { provide: TravelRateCatalog, useValue: new FixedRateCatalog() },
      { provide: SetBudgetSettings, useValue: new SetBudgetSettings(editor) },
      { provide: SetCustomRate, useValue: new SetCustomRate(editor) },
      { provide: ResetCustomRates, useValue: new ResetCustomRates(editor) },
      { provide: SetFreeStays, useValue: new SetFreeStays(editor) },
      { provide: SetBudgetGoal, useValue: new SetBudgetGoal(reader) },
    ],
  });
  const store = TestBed.inject(BudgetStore);
  await store.open(tripId);
  return { store, editor, tripId, stored: async () => (await plans.get(tripId))! };
}

describe('BudgetStore (M2: órdenes seguidas sin esperar)', () => {
  it('moneda y enseguida estilo: el plan final conserva los dos cambios', async () => {
    const { store, stored } = await setup();
    const currency = store.setCurrency('USD');
    const tier = store.setTier('comfort', 'Confort');
    await Promise.all([currency, tier]);
    expect((await stored()).budget).toEqual({ tier: 'comfort', displayCurrency: 'USD' });
    expect(store.plan()?.budget).toEqual({ tier: 'comfort', displayCurrency: 'USD' });
  });

  it('estilo y enseguida moneda: el plan final conserva los dos cambios', async () => {
    const { store, stored } = await setup();
    const tier = store.setTier('budget', 'Mochilero');
    const currency = store.setCurrency('COP');
    await Promise.all([tier, currency]);
    expect((await stored()).budget).toEqual({ tier: 'budget', displayCurrency: 'COP' });
  });

  it('una tarifa escrita justo después de cambiar la moneda queda en la moneda que se veía al escribirla (D-13)', async () => {
    const { store, stored } = await setup();
    const kioto = store.stops()[1];
    const currency = store.setCurrency('USD');
    const rate = store.setRate(kioto, 'lodging', '80');
    await Promise.all([currency, rate]);
    const plan = await stored();
    expect(plan.budget.displayCurrency).toBe('USD');
    const saved = editingRoute(plan).stops.find((s) => s.id === kioto.id)!;
    expect(saved.customRates.lodging).toEqual(eur(80));
  });

  it('recibe en vivo un borrado de parada guardado en PlanEditor para el mismo viaje', async () => {
    const { store, editor, tripId } = await setup();
    expect(store.stops().map((s) => s.place.name)).toEqual(['Tokio', 'Kioto', 'Seúl']);

    const kioto = store.stops()[1];
    await editor.edit(tripId, (plan) => {
      const next = removeStop(plan, editingRoute(plan).id, kioto.id);
      return next.ok ? { ok: true, value: { plan: next.value, value: null } } : next;
    });

    expect(store.stops().map((s) => s.place.name)).toEqual(['Tokio', 'Seúl']);
  });
});

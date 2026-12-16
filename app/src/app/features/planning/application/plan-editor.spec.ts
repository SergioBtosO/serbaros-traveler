import type { Currency } from '@/shared/kernel/domain/currency';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { editingRoute, removeStop, setBudgetSettings, type TripPlan } from '../domain/trip-plan';
import { InMemoryTripPlanRepository } from '../testing/in-memory-trip-plan-repository';
import { StubPlanTripReader } from '../testing/stub-plan-trip-reader';
import { planTripId, samplePlan, stopId } from '../testing/trip-plan-fixtures';
import { PlanEditor } from './plan-editor';
import { RemoveRouteStop } from './route-stop.use-cases';
import { GetTripPlanQuery } from './trip-plan.use-cases';

class DeferredSaveRepository extends InMemoryTripPlanRepository {
  private releaseSave: (() => void) | null = null;
  readonly saveStarted: Promise<void>;
  private markSaveStarted!: () => void;

  constructor(plans: readonly TripPlan[]) {
    super(plans);
    this.saveStarted = new Promise<void>((resolve) => {
      this.markSaveStarted = resolve;
    });
  }

  override async save(plan: TripPlan): Promise<void> {
    this.markSaveStarted();
    await new Promise<void>((resolve) => {
      this.releaseSave = resolve;
    });
    await super.save(plan);
  }

  unblockSave(): void {
    this.releaseSave?.();
  }
}

describe('PlanEditor (cola por viaje y barrera de lectura)', () => {
  it('serializa ediciones concurrentes del mismo viaje sin ConcurrencyConflictError', async () => {
    const tripId = planTripId(1);
    const plans = new InMemoryTripPlanRepository([samplePlan(1)]);
    const reader = new StubPlanTripReader(new Map([[tripId, 'EUR' as Currency]]));
    const editor = new PlanEditor(plans, reader, new SequentialIdGenerator(), new FixedClock());

    const r1 = editor.edit(tripId, (plan) => {
      const updated = removeStop(plan, editingRoute(plan).id, stopId(10));
      return updated.ok ? { ok: true, value: { plan: updated.value, value: null } } : updated;
    });
    const r2 = editor.edit(tripId, (plan) => {
      const updated = setBudgetSettings(plan, { tier: 'comfort', displayCurrency: 'USD' });
      return updated.ok ? { ok: true, value: { plan: updated.value, value: null } } : updated;
    });

    const [first, second] = await Promise.all([r1, r2]);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);

    const saved = await plans.get(tripId);
    expect(editingRoute(saved!).stops.map((s) => s.place.name)).toEqual(['Kioto', 'Seúl']);
    expect(saved!.budget).toEqual({ tier: 'comfort', displayCurrency: 'USD' });
  });

  it('GetTripPlanQuery espera al guardado en curso de RemoveRouteStop y no devuelve la parada borrada', async () => {
    const tripId = planTripId(1);
    const plans = new DeferredSaveRepository([samplePlan(1)]);
    const reader = new StubPlanTripReader(new Map([[tripId, 'EUR' as Currency]]));
    const editor = new PlanEditor(plans, reader, new SequentialIdGenerator(), new FixedClock());
    const remove = new RemoveRouteStop(editor);
    const getPlan = new GetTripPlanQuery(plans, editor);

    const removePromise = remove.execute({ tripId, stopId: stopId(10) });
    await plans.saveStarted;

    let readResolved = false;
    const readPromise = getPlan.execute(tripId).then((plan) => {
      readResolved = true;
      return plan;
    });

    await Promise.resolve();
    expect(readResolved).toBe(false);

    plans.unblockSave();
    const [removed, fetched] = await Promise.all([removePromise, readPromise]);
    expect(removed.ok).toBe(true);
    expect(readResolved).toBe(true);
    expect(editingRoute(fetched!).stops.map((s) => s.place.name)).toEqual(['Kioto', 'Seúl']);
  });

  it('notifica a los suscriptores con el plan guardado y deja de hacerlo al cancelar', async () => {
    const tripId = planTripId(1);
    const plans = new InMemoryTripPlanRepository([samplePlan(1)]);
    const reader = new StubPlanTripReader(new Map([[tripId, 'EUR' as Currency]]));
    const editor = new PlanEditor(plans, reader, new SequentialIdGenerator(), new FixedClock());
    const remove = new RemoveRouteStop(editor);

    const received: number[] = [];
    const off = editor.subscribe((plan) => received.push(editingRoute(plan).stops.length));

    await remove.execute({ tripId, stopId: stopId(10) });
    expect(received).toEqual([2]);

    off();
    await remove.execute({ tripId, stopId: stopId(11) });
    expect(received).toEqual([2]);
  });
});

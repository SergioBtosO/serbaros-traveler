import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { TripId } from '@/shared/kernel/domain/ids';
import { TripPlanRepository } from '../application/trip-plan-repository';
import type { TripPlan } from '../domain/trip-plan';

/** Doble en memoria de TripPlanRepository con la misma semántica que el adaptador Dexie. */
export class InMemoryTripPlanRepository extends TripPlanRepository {
  private readonly store = new Map<string, TripPlan>();
  failWrites = false;

  constructor(plans: readonly TripPlan[] = []) {
    super();
    for (const plan of plans) this.store.set(plan.tripId, structuredClone(plan));
  }

  async get(tripId: TripId): Promise<TripPlan | null> {
    const plan = this.store.get(tripId);
    return plan ? structuredClone(plan) : null;
  }

  async getMany(tripIds: readonly TripId[]): Promise<readonly TripPlan[]> {
    return tripIds
      .map((id) => this.store.get(id))
      .filter((plan): plan is TripPlan => plan !== undefined)
      .map((plan) => structuredClone(plan));
  }

  async save(plan: TripPlan): Promise<void> {
    if (this.failWrites) throw new DOMException('Cuota superada', 'QuotaExceededError');
    const stored = this.store.get(plan.tripId);
    if ((stored?.meta.version ?? 0) !== plan.meta.version - 1) {
      throw new ConcurrencyConflictError('TripPlan', plan.tripId);
    }
    this.store.set(plan.tripId, structuredClone(plan));
  }

  async delete(tripId: TripId): Promise<void> {
    if (this.failWrites) throw new DOMException('Bloqueado', 'InvalidStateError');
    this.store.delete(tripId);
  }
}

import { Injectable, inject } from '@angular/core';
import { PlanningDbTables } from '@/shared/infrastructure/db/planning-tables';
import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { TripId } from '@/shared/kernel/domain/ids';
import { TripPlanRepository } from '../../application/trip-plan-repository';
import type { TripPlan } from '../../domain/trip-plan';
import { toTripPlan, toTripPlanRecord } from './trip-plan-record-mapper';

/** Adaptador Dexie de TripPlanRepository (ADR-009), con control optimista como DexieTripRepository. */
@Injectable()
export class DexieTripPlanRepository extends TripPlanRepository {
  private readonly tables = inject(PlanningDbTables);

  async get(tripId: TripId): Promise<TripPlan | null> {
    const record = await this.tables.tripPlans.get(tripId);
    return record ? toTripPlan(record) : null;
  }

  async getMany(tripIds: readonly TripId[]): Promise<readonly TripPlan[]> {
    const records = await this.tables.tripPlans.bulkGet([...tripIds]);
    return records
      .map((record) => (record ? toTripPlan(record) : null))
      .filter((plan): plan is TripPlan => plan !== null);
  }

  async save(plan: TripPlan): Promise<void> {
    const table = this.tables.tripPlans;
    await table.db.transaction('rw', table, async () => {
      const stored = await table.get(plan.tripId);
      if ((stored?.version ?? 0) !== plan.meta.version - 1) {
        throw new ConcurrencyConflictError('TripPlan', plan.tripId);
      }
      await table.put(toTripPlanRecord(plan));
    });
  }

  async delete(tripId: TripId): Promise<void> {
    await this.tables.tripPlans.delete(tripId);
  }
}

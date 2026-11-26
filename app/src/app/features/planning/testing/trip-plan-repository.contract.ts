import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { TripPlanRepository } from '../application/trip-plan-repository';
import { nextPlanVersion, planTripId, samplePlan } from './trip-plan-fixtures';

export interface TripPlanRepositoryFixture {
  readonly repository: TripPlanRepository;
  readonly reopen: () => TripPlanRepository;
}

/** Test de contrato de TripPlanRepository: doble en memoria y Dexie (fake-indexeddb). */
export function tripPlanRepositoryContract(
  name: string,
  create: () => Promise<TripPlanRepositoryFixture>,
): void {
  describe(`TripPlanRepository · contrato · ${name}`, () => {
    it('sin plan, get devuelve null y getMany no lo incluye', async () => {
      const { repository } = await create();
      expect(await repository.get(planTripId(1))).toBeNull();
      expect(await repository.getMany([planTripId(1)])).toEqual([]);
    });

    it('lo guardado se lee igual, también desde otra instancia', async () => {
      const { repository, reopen } = await create();
      const plan = samplePlan(1);
      await repository.save(plan);
      expect(await repository.get(plan.tripId)).toEqual(plan);
      expect(await reopen().get(plan.tripId)).toEqual(plan);
    });

    it('getMany devuelve solo los planes que existen', async () => {
      const { repository } = await create();
      await repository.save(samplePlan(1));
      await repository.save(samplePlan(2));
      const plans = await repository.getMany([planTripId(2), planTripId(9), planTripId(1)]);
      expect(plans.map((p) => p.tripId).sort()).toEqual([planTripId(1), planTripId(2)]);
    });

    it('control optimista: no pisa una versión más nueva (O2)', async () => {
      const { repository, reopen } = await create();
      const plan = samplePlan(1);
      await repository.save(plan);
      await repository.save(nextPlanVersion(plan, '2026-11-26T10:00:00.000Z'));
      await expect(
        reopen().save(nextPlanVersion(plan, '2026-11-26T10:01:00.000Z')),
      ).rejects.toBeInstanceOf(ConcurrencyConflictError);
      await expect(repository.save(samplePlan(1))).rejects.toBeInstanceOf(ConcurrencyConflictError);
    });

    it('delete borra el plan y es idempotente', async () => {
      const { repository, reopen } = await create();
      await repository.save(samplePlan(1));
      await repository.delete(planTripId(1));
      await repository.delete(planTripId(1));
      expect(await reopen().get(planTripId(1))).toBeNull();
    });
  });
}

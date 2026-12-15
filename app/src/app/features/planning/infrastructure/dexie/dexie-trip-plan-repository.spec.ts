import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { PlanningDbTables } from '@/shared/infrastructure/db/planning-tables';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { InMemoryTripPlanRepository } from '../../testing/in-memory-trip-plan-repository';
import { planTripId, samplePlan } from '../../testing/trip-plan-fixtures';
import { tripPlanRepositoryContract } from '../../testing/trip-plan-repository.contract';
import { DexieTripPlanRepository } from './dexie-trip-plan-repository';
import { toTripPlanRecord } from './trip-plan-record-mapper';

function dexieRepository(factory: IDBFactory, name: string) {
  const db = new TravelerDb(name, { indexedDB: factory, IDBKeyRange });
  const injector = Injector.create({
    providers: [
      { provide: PlanningDbTables, useValue: db },
      { provide: DexieTripPlanRepository, useClass: DexieTripPlanRepository },
    ],
  });
  return { repo: injector.get(DexieTripPlanRepository), db };
}

let dbCount = 0;

tripPlanRepositoryContract('memoria', async () => {
  const repository = new InMemoryTripPlanRepository();
  return { repository, reopen: () => repository };
});

tripPlanRepositoryContract('Dexie (fake-indexeddb)', async () => {
  const factory = new IDBFactory();
  const name = `plans-test-${++dbCount}`;
  return {
    repository: dexieRepository(factory, name).repo,
    reopen: () => dexieRepository(factory, name).repo,
  };
});

describe('DexieTripPlanRepository', () => {
  it('trata como ilegible un plan que no cumple las invariantes, sin borrarlo', async () => {
    const { repo, db } = dexieRepository(new IDBFactory(), 'plans-corrupt');
    const record = toTripPlanRecord(samplePlan(1));
    await db.tripPlans.put({ ...record, data: { ...record.data, routes: [] } });
    expect(await repo.get(planTripId(1))).toBeNull();
    expect(await repo.getMany([planTripId(1)])).toEqual([]);
    expect(await db.tripPlans.count()).toBe(1);
  });

  it('M4: rechaza ids que no son UUID, transportes o monedas fuera de su conjunto', async () => {
    const { repo, db } = dexieRepository(new IDBFactory(), 'plans-invalid');
    const record = toTripPlanRecord(samplePlan(1));
    const data = record.data as unknown as {
      routes: { stops: Record<string, unknown>[] }[];
      budget: Record<string, unknown>;
    };
    const withStop = (patch: Record<string, unknown>) => ({
      ...data,
      routes: [{ ...data.routes[0], stops: [{ ...data.routes[0]!.stops[0], ...patch }] }],
    });
    const invalid = [
      { ...record, tripId: 'trip_legacy' },
      { ...record, tripId: planTripId(2), data: withStop({ id: 'stop_1' }) },
      { ...record, tripId: planTripId(3), data: withStop({ transportFromPrev: 'teletransporte' }) },
      {
        ...record,
        tripId: planTripId(4),
        data: { ...data, budget: { ...data.budget, displayCurrency: 'XYZ' } },
      },
    ];
    await db.tripPlans.bulkPut(invalid);
    for (const r of invalid) expect(await repo.get(r.tripId as never)).toBeNull();
    expect(await db.tripPlans.count()).toBe(invalid.length);
  });
});

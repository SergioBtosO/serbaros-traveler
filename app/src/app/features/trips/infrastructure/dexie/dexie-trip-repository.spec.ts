import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { TripsDbTables } from '@/shared/infrastructure/db/trips-tables';
import type { Instant } from '@/shared/kernel/domain/time';
import { InMemoryTripRepository } from '../../testing/in-memory-trip-repository';
import { sampleTrip, tripId } from '../../testing/trip-fixtures';
import { tripRepositoryContract } from '../../testing/trip-repository.contract';
import { DexieTripRepository } from './dexie-trip-repository';
import { TRIP_RECORD_SCHEMA, toTripRecord } from './trip-record-mapper';

/** Repositorio Dexie sobre una base fake-indexeddb aislada. */
function dexieRepository(factory: IDBFactory, name: string) {
  const db = new TravelerDb(name, { indexedDB: factory, IDBKeyRange });
  const injector = Injector.create({
    providers: [
      { provide: TripsDbTables, useValue: db },
      { provide: DexieTripRepository, useClass: DexieTripRepository },
    ],
  });
  return { repo: injector.get(DexieTripRepository), db };
}

let dbCount = 0;

tripRepositoryContract('memoria', async () => {
  const repository = new InMemoryTripRepository();
  return { repository, reopen: () => repository };
});

tripRepositoryContract('Dexie (fake-indexeddb)', async () => {
  const factory = new IDBFactory();
  const name = `trips-test-${++dbCount}`;
  return {
    repository: dexieRepository(factory, name).repo,
    reopen: () => dexieRepository(factory, name).repo,
  };
});

describe('DexieTripRepository', () => {
  it('guarda identidad y metadatos en columnas y el agregado en data', async () => {
    const { repo, db } = dexieRepository(new IDBFactory(), 'trips-shape');
    const trip = sampleTrip(1);
    await repo.save(trip);
    const record = await db.trips.get(trip.id);
    expect(record).toMatchObject({
      id: trip.id,
      schemaVersion: TRIP_RECORD_SCHEMA,
      version: 1,
      createdAt: trip.meta.createdAt,
      updatedAt: trip.meta.updatedAt,
    });
    expect(record?.data['definition']).toEqual(trip.definition);
  });

  it('omite de la lista los registros ilegibles sin borrarlos', async () => {
    const { repo, db } = dexieRepository(new IDBFactory(), 'trips-corrupt');
    await repo.save(sampleTrip(1));
    const good = toTripRecord(sampleTrip(2));
    await db.trips.bulkPut([
      { ...good, id: tripId(3), data: { definition: { title: '' } } },
      { ...good, id: tripId(4), schemaVersion: 99 },
      { ...good, id: tripId(5), updatedAt: 'ayer' as Instant },
    ]);
    expect((await repo.list()).map((t) => t.id)).toEqual([tripId(1)]);
    expect(await repo.get(tripId(3))).toBeNull();
    expect(await db.trips.count()).toBe(4);
  });

  it('M4: rechaza registros con ids que no son UUID o enumerados fuera de su conjunto', async () => {
    const { repo, db } = dexieRepository(new IDBFactory(), 'trips-invalid');
    const good = toTripRecord(sampleTrip(1));
    const data = good.data as unknown as {
      definition: Record<string, unknown>;
      members: Record<string, unknown>[];
    };
    const withMember = (patch: Record<string, unknown>) => ({
      ...data,
      members: [{ ...data.members[0], ...patch }],
    });
    const invalid = [
      { ...good, id: 'trip_1700000000000_ab12' }, // id legacy, no UUID
      { ...good, id: tripId(2), data: withMember({ status: 'desconocido' }) },
      { ...good, id: tripId(3), data: withMember({ role: 'Líder' }) },
      { ...good, id: tripId(4), data: withMember({ id: 'trv_1' }) },
      {
        ...good,
        id: tripId(5),
        data: { ...data, definition: { ...data.definition, baseCurrency: 'GBP' } },
      },
    ];
    await db.trips.bulkPut(invalid);
    for (const record of invalid) expect(await repo.get(record.id as never)).toBeNull();
    expect(await repo.list()).toEqual([]);
    expect(await db.trips.count()).toBe(invalid.length); // nunca se borran ni reescriben
  });

  it('el control optimista funciona también dentro de una transacción exterior', async () => {
    const { repo, db } = dexieRepository(new IDBFactory(), 'trips-nested');
    const trip = sampleTrip(1);
    await expect(
      db.transaction('rw', db.tables, async () => {
        await repo.save(trip);
        await repo.save(trip); // la misma versión otra vez: conflicto
      }),
    ).rejects.toThrow('cambió mientras se editaba');
    expect(await db.trips.count()).toBe(0); // la transacción exterior se deshizo entera
  });
});

import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { DexieTransactionRunner } from './dexie-transaction-runner';
import { DexieTripScopedDataEraser } from './dexie-trip-scoped-data-eraser';
import { TravelerDb } from './traveler-db';

const payload = (tripId: string) => ({
  tripId,
  payloadVersion: 1 as const,
  payload: '{}',
  createdAt: '2026-11-26T10:00:00.000Z',
});

function setup(name: string) {
  const db = new TravelerDb(name, { indexedDB: new IDBFactory(), IDBKeyRange });
  const injector = Injector.create({
    providers: [
      { provide: TravelerDb, useValue: db },
      { provide: DexieTripScopedDataEraser, useClass: DexieTripScopedDataEraser },
      { provide: DexieTransactionRunner, useClass: DexieTransactionRunner },
    ],
  });
  return {
    db,
    eraser: injector.get(DexieTripScopedDataEraser),
    tx: injector.get(DexieTransactionRunner),
  };
}

describe('DexieTripScopedDataEraser', () => {
  it('borra el legacyPayload del viaje, no toca los demás y es idempotente', async () => {
    const { db, eraser } = setup('eraser-basic');
    await db.legacyPayloads.bulkPut([payload('t1'), payload('t2')]);
    await eraser.eraseTrip('t1');
    await eraser.eraseTrip('t1');
    expect((await db.legacyPayloads.toArray()).map((r) => r.tripId)).toEqual(['t2']);
  });

  it('dentro de una transacción que falla no borra nada', async () => {
    const { db, eraser, tx } = setup('eraser-rollback');
    await db.legacyPayloads.put(payload('t1'));
    await expect(
      tx.run(async () => {
        await eraser.eraseTrip('t1');
        throw new Error('fallo a mitad');
      }),
    ).rejects.toThrow('fallo a mitad');
    expect(await db.legacyPayloads.count()).toBe(1);
  });
});

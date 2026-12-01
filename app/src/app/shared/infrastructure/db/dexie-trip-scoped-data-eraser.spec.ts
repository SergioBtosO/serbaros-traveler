import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import type { Instant } from '@/shared/kernel/domain/time';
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

  it('borra también la bitácora del viaje y su marca de «Borrar historial» (RN-10)', async () => {
    const { db, eraser } = setup('eraser-activity');
    const row = (id: string, tripId: string) => ({
      id,
      tripId,
      at: '2026-11-28T10:00:00.000Z',
      category: 'route',
      text: 'Ruta',
    });
    await db.activity.bulkPut([row('a1', 't1'), row('a2', 't2')]);
    await db.meta.put({ key: 'activity-cleared:t1', value: 'x', updatedAt: 'x' });
    await eraser.eraseTrip('t1');
    expect((await db.activity.toArray()).map((r) => r.id)).toEqual(['a2']);
    expect(await db.meta.get('activity-cleared:t1')).toBeUndefined();
  });

  it('borra los adjuntos del viaje (ADR-017) y no los de otros', async () => {
    const { db, eraser } = setup('eraser-files');
    const file = (id: string, tripId: string) => ({
      id,
      tripId,
      mimeType: 'image/jpeg',
      sizeBytes: 3,
      blob: new Blob(['abc'], { type: 'image/jpeg' }),
      createdAt: '2026-11-28T10:00:00.000Z',
    });
    await db.files.bulkPut([file('f1', 't1'), file('f2', 't2')]);
    await eraser.eraseTrip('t1');
    expect((await db.files.toArray()).map((r) => r.id)).toEqual(['f2']);
  });

  it('borra los pagos, el fondo común y las tasas propias del viaje (S06) y no los de otros', async () => {
    const { db, eraser } = setup('eraser-finance');
    const root = (tripId: string) => ({
      tripId,
      schemaVersion: 1,
      version: 1,
      createdAt: '2026-11-30T10:00:00.000Z' as Instant,
      updatedAt: '2026-11-30T10:00:00.000Z' as Instant,
      data: {},
    });
    await db.payments.bulkPut([
      { ...root('t1'), id: 'p1' },
      { ...root('t2'), id: 'p2' },
    ]);
    await db.commonFunds.bulkPut([root('t1'), root('t2')]);
    await db.tripExchangeRates.bulkPut([root('t1'), root('t2')]);
    await db.migrations.bulkPut([
      {
        id: 'm-pay-t1',
        sourceKey: 'localStorage#finance-payments-v1',
        checksum: 't1:fnv1a64:00000001',
        appliedAt: '2026-11-30T10:00:00.000Z',
        backupId: '',
        counts: { payments: 1 },
        idMap: {},
      },
      {
        id: 'm-pay-t2',
        sourceKey: 'localStorage#finance-payments-v1',
        checksum: 't2:fnv1a64:00000002',
        appliedAt: '2026-11-30T10:00:00.000Z',
        backupId: '',
        counts: { payments: 1 },
        idMap: {},
      },
      {
        id: 'm-ag-t1',
        sourceKey: 'localStorage#agenda-v1',
        checksum: 't1:fnv1a64:00000003',
        appliedAt: '2026-11-30T10:00:00.000Z',
        backupId: '',
        counts: { entries: 1 },
        idMap: {},
      },
    ]);
    await eraser.eraseTrip('t1');
    expect((await db.payments.toArray()).map((r) => r.id)).toEqual(['p2']);
    expect((await db.commonFunds.toArray()).map((r) => r.tripId)).toEqual(['t2']);
    expect((await db.tripExchangeRates.toArray()).map((r) => r.tripId)).toEqual(['t2']);
    expect((await db.migrations.toArray()).map((r) => r.id)).toEqual(['m-ag-t1', 'm-pay-t2']);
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

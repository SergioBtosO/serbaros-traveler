import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { DataPortabilityDbTables } from '@/shared/infrastructure/db/data-portability-tables';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { Clock } from '@/shared/kernel/application/clock';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { splitPendingPayload } from '../../domain/pending-trip-payload';
import type { PortableTrip } from '../../domain/portable-trip';
import { FIXTURES } from '../../testing/legacy-fixtures';
import { DexieBackupStore } from './dexie-backup-store';
import { DexieMigrationLog } from './dexie-migration-log';
import { DexiePendingTripPayloadStore, toPayloadRecord } from './dexie-pending-trip-payload-store';

let n = 0;
function setup() {
  const db = new TravelerDb(`portability-test-${++n}`, {
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  const injector = Injector.create({
    providers: [
      { provide: DataPortabilityDbTables, useValue: db },
      { provide: Clock, useValue: new FixedClock('2026-11-26T10:00:00.000Z') },
      { provide: DexieBackupStore, useClass: DexieBackupStore },
      { provide: DexieMigrationLog, useClass: DexieMigrationLog },
      { provide: DexiePendingTripPayloadStore, useClass: DexiePendingTripPayloadStore },
    ],
  });
  return {
    db,
    backups: injector.get(DexieBackupStore),
    log: injector.get(DexieMigrationLog),
    payloads: injector.get(DexiePendingTripPayloadStore),
  };
}

const backup = (id: string, createdAt: string) => ({
  id,
  createdAt,
  reason: 'pre-import' as const,
  checksum: 'abc',
  sizeBytes: 2,
  format: 'serbaros-traveler-backup/5',
  label: '1 viaje',
  payload: '{}',
});

describe('Adaptadores Dexie de data-portability (fake-indexeddb)', () => {
  it('DexieBackupStore: guarda, lee, lista sin payload (más reciente primero) y borra', async () => {
    const { backups } = setup();
    await backups.save(backup('a', '2026-11-25T10:00:00.000Z'));
    await backups.save(backup('b', '2026-11-26T10:00:00.000Z'));
    expect((await backups.get('a'))?.payload).toBe('{}');
    const list = await backups.list();
    expect(list.map((x) => x.id)).toEqual(['b', 'a']);
    expect(list[0]).not.toHaveProperty('payload');
    await backups.delete('a');
    expect(await backups.get('a')).toBeNull();
  });

  it('DexieMigrationLog: busca por [sourceKey+checksum] y ordena por appliedAt', async () => {
    const { db, log } = setup();
    const record = (id: string, checksum: string, appliedAt: string) => ({
      id,
      sourceKey: 'localStorage',
      checksum,
      appliedAt,
      backupId: 'b',
      counts: {},
      idMap: {},
    });
    await db.migrations.bulkPut([
      record('m2', 'y', '2026-11-26T10:00:00.000Z'),
      record('m1', 'x', '2026-11-25T10:00:00.000Z'),
    ]);
    expect((await log.find('localStorage', 'x'))?.id).toBe('m1');
    expect(await log.find('localStorage', 'z')).toBeNull();
    expect((await log.latest())?.id).toBe('m2');
    expect((await log.list()).map((r) => r.id)).toEqual(['m1', 'm2']);
  });

  it('DexiePendingTripPayloadStore: lee el payload guardado y descarta el ilegible', async () => {
    const { db, payloads } = setup();
    const trip = structuredClone(FIXTURES.multitripV4.trips[0]!) as unknown as PortableTrip;
    const { pending } = splitPendingPayload(trip);
    await db.legacyPayloads.put(toPayloadRecord(pending, '2026-11-26T10:00:00.000Z'));
    await db.legacyPayloads.put({
      tripId: 'roto',
      payloadVersion: 1,
      payload: '{no json',
      createdAt: '2026-11-26T10:00:00.000Z',
    });
    expect(await payloads.get(trip.id)).toEqual(pending);
    expect(await payloads.get('roto')).toBeNull();
    expect((await payloads.list()).map((p) => p.tripId)).toEqual([trip.id]);
  });

  it('DexiePendingTripPayloadStore.put: guarda el payload de un viaje nuevo y nunca pisa uno existente', async () => {
    const { payloads } = setup();
    const trip = structuredClone(FIXTURES.multitripV4.trips[0]!) as unknown as PortableTrip;
    const { pending } = splitPendingPayload(trip);
    await payloads.put(pending);
    expect(await payloads.get(trip.id)).toEqual(pending);
    await expect(payloads.put({ ...pending, history: [] })).rejects.toThrow();
    expect(await payloads.get(trip.id)).toEqual(pending);
  });
});

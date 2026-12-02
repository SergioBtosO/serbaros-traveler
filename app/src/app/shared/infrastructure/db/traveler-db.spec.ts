import { Injector } from '@angular/core';
import Dexie from 'dexie';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import type { LocalStoreEvent } from '@/shared/kernel/application/local-store-status';
import type { Instant } from '@/shared/kernel/domain/time';
import { DexieLocalStoreStatus } from './dexie-local-store-status';
import { DexieTransactionRunner } from './dexie-transaction-runner';
import { TravelerDb, type TripRecord } from './traveler-db';

const options = (factory: IDBFactory) => ({ indexedDB: factory, IDBKeyRange });

const trip = (id: string, updatedAt = '2026-11-25T10:00:00.000Z'): TripRecord => ({
  id,
  schemaVersion: 1,
  version: 1,
  createdAt: '2026-11-25T10:00:00.000Z' as Instant,
  updatedAt: updatedAt as Instant,
  data: { title: 'Viaje de prueba' },
});

function runnerFor(db: TravelerDb) {
  return Injector.create({
    providers: [
      { provide: TravelerDb, useValue: db },
      { provide: DexieTransactionRunner, useClass: DexieTransactionRunner },
    ],
  }).get(DexieTransactionRunner);
}

describe('TravelerDb · esquema', () => {
  it('v7 declara las tablas de S02–S06 y geocodeCache (S07)', async () => {
    const db = new TravelerDb('schema-v7', options(new IDBFactory()));
    await db.open();
    expect(db.verno).toBe(7);
    expect(db.activity.schema.indexes.map((i) => i.name).sort()).toEqual(['[tripId+at]', 'tripId']);
    expect(db.tables.map((t) => t.name).sort()).toEqual([
      'activity',
      'agendaEntries',
      'backups',
      'bookingGates',
      'bookingItems',
      'commonFunds',
      'experiences',
      'files',
      'geocodeCache',
      'legacyPayloads',
      'meta',
      'migrations',
      'payments',
      'profile',
      'tripExchangeRates',
      'tripPlans',
      'trips',
    ]);
    expect(db.geocodeCache.schema.primKey.keyPath).toBe('queryKey');
    expect(db.geocodeCache.schema.indexes.map((i) => i.name)).toEqual(['expiresAt']);
    expect(db.payments.schema.primKey.keyPath).toBe('id');
    expect(db.payments.schema.indexes.map((i) => i.name)).toEqual(['tripId']);
    expect(db.commonFunds.schema.primKey.keyPath).toBe('tripId');
    expect(db.tripExchangeRates.schema.primKey.keyPath).toBe('tripId');
    expect(db.bookingGates.schema.primKey.keyPath).toBe('tripId');
    expect(db.bookingItems.schema.indexes.map((i) => i.name).sort()).toEqual([
      '[tripId+sourceKey]',
      'tripId',
    ]);
    expect(db.bookingItems.schema.indexes.every((i) => !i.unique)).toBe(true);
    expect(db.agendaEntries.schema.indexes.map((i) => i.name).sort()).toEqual([
      '[tripId+date]',
      'tripId',
    ]);
    expect(db.experiences.schema.primKey.keyPath).toEqual(['tripId', 'itemKey']);
    expect(db.files.schema.indexes.map((i) => i.name)).toEqual(['tripId']);
    expect(db.migrations.schema.indexes.map((i) => i.name)).toContain('[sourceKey+checksum]');
    expect(db.trips.schema.primKey.keyPath).toBe('id');
    expect(db.trips.schema.indexes.map((i) => i.name).sort()).toEqual(['legacyId', 'updatedAt']);
    expect(db.tripPlans.schema.primKey.keyPath).toBe('tripId');
    db.close();
  });

  it('actualizar de v1 a v2 conserva el perfil guardado en S02', async () => {
    const factory = new IDBFactory();
    const v1 = new Dexie('upgrade-v1-v2', options(factory));
    v1.version(1).stores({ profile: 'key' });
    const profile = {
      key: 'current',
      id: '00000000-0000-4000-8000-000000000001',
      name: 'Viajera de prueba',
      createdAt: '2026-11-25T10:00:00.000Z',
      seenNotifications: ['start_t1_2026-12-01'],
    };
    await v1.table('profile').put(profile);
    v1.close();

    const db = new TravelerDb('upgrade-v1-v2', options(factory));
    expect(await db.profile.get('current')).toEqual(profile);
    expect(await db.trips.count()).toBe(0);
    db.close();
  });

  it('actualizar de v2 a v6 conserva las filas de todas las tablas (M2)', async () => {
    const factory = new IDBFactory();
    const v2 = new Dexie('upgrade-v2-v3', options(factory));
    v2.version(1).stores({ profile: 'key' });
    v2.version(2).stores({
      trips: 'id, updatedAt, legacyId',
      tripPlans: 'tripId',
      backups: 'id, createdAt, reason',
      migrations: 'id, [sourceKey+checksum], appliedAt',
      legacyPayloads: 'tripId',
    });
    const rows: Record<string, object[]> = {
      profile: [{ key: 'current', id: '00000000-0000-4000-8000-000000000001', name: 'Viajera' }],
      trips: [trip('t1'), trip('t2', '2026-11-26T10:00:00.000Z')],
      tripPlans: [{ ...trip('p1'), tripId: 't1' }],
      backups: [{ id: 'b1', createdAt: '2026-11-25T10:00:00.000Z', reason: 'manual' }],
      migrations: [
        { id: 'm1', sourceKey: 'k', checksum: 'c', appliedAt: '2026-11-25T10:00:00.000Z' },
      ],
      legacyPayloads: [{ tripId: 't1', payloadVersion: 1 }],
    };
    for (const [table, values] of Object.entries(rows)) await v2.table(table).bulkPut(values);
    v2.close();

    const db = new TravelerDb('upgrade-v2-v3', options(factory));
    await db.open();
    expect(db.verno).toBe(7);
    for (const [table, values] of Object.entries(rows)) {
      expect(await db.table(table).toArray()).toEqual(values);
    }
    expect(await db.table('meta').count()).toBe(0);
    expect(await db.table('activity').count()).toBe(0);
    db.close();
  });

  it('actualizar de v4 a v5 conserva las filas de todas las tablas y deja vacías las nuevas', async () => {
    const factory = new IDBFactory();
    const v4 = new Dexie('upgrade-v4-v5', options(factory));
    v4.version(1).stores({ profile: 'key' });
    v4.version(2).stores({
      trips: 'id, updatedAt, legacyId',
      tripPlans: 'tripId',
      backups: 'id, createdAt, reason',
      migrations: 'id, [sourceKey+checksum], appliedAt',
      legacyPayloads: 'tripId',
    });
    v4.version(3).stores({ meta: 'key' });
    v4.version(4).stores({ activity: 'id, tripId, [tripId+at]' });
    const rows: Record<string, object[]> = {
      profile: [{ key: 'current', id: '00000000-0000-4000-8000-000000000001', name: 'Viajera' }],
      trips: [trip('t1')],
      tripPlans: [{ ...trip('p1'), tripId: 't1' }],
      backups: [{ id: 'b1', createdAt: '2026-11-25T10:00:00.000Z', reason: 'manual' }],
      migrations: [
        { id: 'm1', sourceKey: 'k', checksum: 'c', appliedAt: '2026-11-25T10:00:00.000Z' },
      ],
      // El payload legacy de reservas y agenda se queda donde está hasta que S05 lo consuma (B1).
      legacyPayloads: [{ tripId: 't1', payloadVersion: 1, payload: '{"booking":{"items":[]}}' }],
      meta: [{ key: 'legacy-notice', value: 'dismissed', updatedAt: '2026-11-26T10:00:00.000Z' }],
      activity: [{ id: 'a1', tripId: 't1', at: '2026-11-27T10:00:00.000Z', text: 'Creó el viaje' }],
    };
    for (const [table, values] of Object.entries(rows)) await v4.table(table).bulkPut(values);
    v4.close();

    const db = new TravelerDb('upgrade-v4-v5', options(factory));
    await db.open();
    expect(db.verno).toBe(7);
    for (const [table, values] of Object.entries(rows)) {
      expect(await db.table(table).toArray()).toEqual(values);
    }
    for (const table of ['bookingGates', 'bookingItems', 'agendaEntries', 'experiences', 'files']) {
      expect(await db.table(table).count()).toBe(0);
    }
    db.close();
  });

  it('actualizar de v5 a v6 conserva las filas de todas las tablas y deja vacías las de finanzas', async () => {
    const factory = new IDBFactory();
    const v5 = new Dexie('upgrade-v5-v6', options(factory));
    v5.version(1).stores({ profile: 'key' });
    v5.version(2).stores({
      trips: 'id, updatedAt, legacyId',
      tripPlans: 'tripId',
      backups: 'id, createdAt, reason',
      migrations: 'id, [sourceKey+checksum], appliedAt',
      legacyPayloads: 'tripId',
    });
    v5.version(3).stores({ meta: 'key' });
    v5.version(4).stores({ activity: 'id, tripId, [tripId+at]' });
    v5.version(5).stores({
      bookingGates: 'tripId',
      bookingItems: 'id, tripId, [tripId+sourceKey]',
      agendaEntries: 'id, tripId, [tripId+date]',
      experiences: '[tripId+itemKey], tripId',
      files: 'id, tripId',
    });
    const rows: Record<string, object[]> = {
      profile: [{ key: 'current', id: '00000000-0000-4000-8000-000000000001', name: 'Viajera' }],
      trips: [trip('t1')],
      tripPlans: [{ ...trip('p1'), tripId: 't1' }],
      backups: [{ id: 'b1', createdAt: '2026-11-25T10:00:00.000Z', reason: 'manual' }],
      migrations: [
        { id: 'm1', sourceKey: 'k', checksum: 'c', appliedAt: '2026-11-25T10:00:00.000Z' },
      ],
      // Pagos, fondo y subgrupos del legacy se quedan en el payload hasta que finance los consuma (B1).
      legacyPayloads: [
        {
          tripId: 't1',
          payloadVersion: 1,
          payload:
            '{"booking":{"payments":[{"id":"p1"}],"fund":{"closed":false,"contributions":[]}}}',
        },
      ],
      meta: [{ key: 'legacy-notice', value: 'dismissed', updatedAt: '2026-11-26T10:00:00.000Z' }],
      activity: [{ id: 'a1', tripId: 't1', at: '2026-11-27T10:00:00.000Z', text: 'Creó el viaje' }],
      bookingGates: [{ ...trip('g1'), tripId: 't1' }],
      bookingItems: [{ ...trip('i1'), tripId: 't1', sourceKey: 'lodging_s1' }],
      agendaEntries: [{ ...trip('e1'), tripId: 't1', date: '2026-12-01' }],
      experiences: [{ tripId: 't1', itemKey: 'entry:e1', done: true }],
      files: [{ id: 'f1', tripId: 't1', mimeType: 'image/jpeg', sizeBytes: 3 }],
    };
    for (const [table, values] of Object.entries(rows)) await v5.table(table).bulkPut(values);
    v5.close();

    const db = new TravelerDb('upgrade-v5-v6', options(factory));
    await db.open();
    expect(db.verno).toBe(7);
    for (const [table, values] of Object.entries(rows)) {
      expect(await db.table(table).toArray()).toEqual(values);
    }
    for (const table of ['payments', 'commonFunds', 'tripExchangeRates', 'geocodeCache']) {
      expect(await db.table(table).count()).toBe(0);
    }
    db.close();
  });

  it('actualizar de v6 a v7 conserva las filas de todas las tablas y deja vacía geocodeCache', async () => {
    const factory = new IDBFactory();
    const v6 = new Dexie('upgrade-v6-v7', options(factory));
    v6.version(1).stores({ profile: 'key' });
    v6.version(2).stores({
      trips: 'id, updatedAt, legacyId',
      tripPlans: 'tripId',
      backups: 'id, createdAt, reason',
      migrations: 'id, [sourceKey+checksum], appliedAt',
      legacyPayloads: 'tripId',
    });
    v6.version(3).stores({ meta: 'key' });
    v6.version(4).stores({ activity: 'id, tripId, [tripId+at]' });
    v6.version(5).stores({
      bookingGates: 'tripId',
      bookingItems: 'id, tripId, [tripId+sourceKey]',
      agendaEntries: 'id, tripId, [tripId+date]',
      experiences: '[tripId+itemKey], tripId',
      files: 'id, tripId',
    });
    v6.version(6).stores({
      payments: 'id, tripId',
      commonFunds: 'tripId',
      tripExchangeRates: 'tripId',
    });
    const rows: Record<string, object[]> = {
      profile: [{ key: 'current', id: '00000000-0000-4000-8000-000000000001', name: 'Viajera' }],
      trips: [trip('t1')],
      tripPlans: [{ ...trip('p1'), tripId: 't1' }],
      payments: [{ ...trip('pay1'), tripId: 't1', amountCents: 1200 }],
      commonFunds: [{ ...trip('cf1'), tripId: 't1', closed: false }],
      tripExchangeRates: [{ ...trip('fx1'), tripId: 't1', rates: { USD: 1.08 } }],
    };
    for (const [table, values] of Object.entries(rows)) await v6.table(table).bulkPut(values);
    v6.close();

    const db = new TravelerDb('upgrade-v6-v7', options(factory));
    await db.open();
    expect(db.verno).toBe(7);
    for (const [table, values] of Object.entries(rows)) {
      expect(await db.table(table).toArray()).toEqual(values);
    }
    expect(await db.geocodeCache.count()).toBe(0);
    db.close();
  });

  it('busca partidas por [tripId+sourceKey] y admite claves repetidas del legacy (RN-40)', async () => {
    const db = new TravelerDb('booking-source-key', options(new IDBFactory()));
    const item = (id: string, tripId: string, sourceKey?: string) => ({
      ...trip(id),
      tripId,
      ...(sourceKey ? { sourceKey } : {}),
    });
    await db.bookingItems.bulkPut([
      item('i1', 't1', 'lodging_s1'),
      item('i2', 't1', 'lodging_s1'),
      item('i3', 't2', 'lodging_s1'),
      item('i4', 't1'),
    ]);
    const hits = await db.bookingItems
      .where('[tripId+sourceKey]')
      .equals(['t1', 'lodging_s1'])
      .toArray();
    expect(hits.map((i) => i.id).sort()).toEqual(['i1', 'i2']);
    expect(await db.bookingItems.where('tripId').equals('t1').count()).toBe(3);
    db.close();
  });

  it('ordena por updatedAt con el índice', async () => {
    const db = new TravelerDb('order', options(new IDBFactory()));
    await db.trips.bulkPut([
      trip('a', '2026-11-20T10:00:00.000Z'),
      trip('b', '2026-11-25T10:00:00.000Z'),
    ]);
    const ids = (await db.trips.orderBy('updatedAt').reverse().toArray()).map((t) => t.id);
    expect(ids).toEqual(['b', 'a']);
    db.close();
  });
});

describe('DexieTransactionRunner', () => {
  it('confirma lo escrito en varias tablas si el trabajo termina bien', async () => {
    const db = new TravelerDb('tx-ok', options(new IDBFactory()));
    const result = await runnerFor(db).run(async () => {
      await db.trips.put(trip('t1'));
      await db.tripPlans.put({ ...trip('x'), tripId: 't1' });
      return 'hecho';
    });
    expect(result).toBe('hecho');
    expect(await db.trips.count()).toBe(1);
    expect(await db.tripPlans.count()).toBe(1);
    db.close();
  });

  it('deshace todo si el trabajo lanza a mitad (atomicidad entre raíces)', async () => {
    const db = new TravelerDb('tx-rollback', options(new IDBFactory()));
    await db.trips.put(trip('previo'));
    await expect(
      runnerFor(db).run(async () => {
        await db.trips.put(trip('t1'));
        await db.trips.delete('previo');
        throw new Error('fallo a mitad');
      }),
    ).rejects.toThrow('fallo a mitad');
    expect((await db.trips.toArray()).map((t) => t.id)).toEqual(['previo']);
    db.close();
  });

  it('una transacción anidada reutiliza la exterior', async () => {
    const db = new TravelerDb('tx-nested', options(new IDBFactory()));
    const runner = runnerFor(db);
    await expect(
      runner.run(async () => {
        await runner.run(async () => db.trips.put(trip('interior')));
        throw new Error('fallo exterior');
      }),
    ).rejects.toThrow('fallo exterior');
    expect(await db.trips.count()).toBe(0);
    db.close();
  });
});

describe('TravelerDb · varias pestañas (O4)', () => {
  it('si otra pestaña abre una versión más nueva, cierra la conexión y avisa outdated', async () => {
    const factory = new IDBFactory();
    const db = new TravelerDb('tabs-outdated', options(factory));
    await db.open();
    const status = Injector.create({
      providers: [
        { provide: TravelerDb, useValue: db },
        { provide: DexieLocalStoreStatus, useClass: DexieLocalStoreStatus },
      ],
    }).get(DexieLocalStoreStatus);
    const events: LocalStoreEvent[] = [];
    status.subscribe((e) => events.push(e));

    const newer = new Dexie('tabs-outdated', options(factory));
    // Una versión posterior a la actual (v7).
    newer
      .version(8)
      .stores({ profile: 'key', trips: 'id, updatedAt, legacyId', tripPlans: 'tripId' });
    await newer.open(); // no queda bloqueada: la pestaña vieja cerró

    expect(events).toEqual(['outdated']);
    expect(db.isOpen()).toBe(false);
    await expect(db.trips.count()).rejects.toThrow();

    // Quien se suscribe tarde también recibe el último aviso.
    const late: LocalStoreEvent[] = [];
    status.subscribe((e) => late.push(e));
    expect(late).toEqual(['outdated']);
    newer.close();
  });

  it('si una pestaña con la versión anterior no se cierra, avisa blocked', async () => {
    const factory = new IDBFactory();
    // Pestaña vieja que no atiende versionchange (por ejemplo, otra app antigua).
    const old = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open('tabs-blocked', 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore('profile', { keyPath: 'key' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    const db = new TravelerDb('tabs-blocked', options(factory));
    const events: LocalStoreEvent[] = [];
    db.onLifecycle((e) => events.push(e));
    const opening = db.open();
    await vi.waitFor(() => expect(events).toEqual(['blocked']));

    old.close();
    await opening;
    expect(db.verno).toBe(7);
    db.close();
  });
});

import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { AccountCopy } from '@/shared/kernel/application/account-copy';
import { FakeAccountCopy } from '@/shared/kernel/testing/memory-account-copy';
import { DexieLocalDataEraser } from './dexie-local-data-eraser';
import { TravelerDb } from './traveler-db';

describe('DexieLocalDataEraser (D-26)', () => {
  it('vacía todas las tablas de TravelerDb y no toca localStorage', async () => {
    const db = new TravelerDb('erase-all', { indexedDB: new IDBFactory(), IDBKeyRange });
    localStorage.setItem('serbaros_tracker_multitrip_v4', '{"trips":[]}');
    await db.profile.put({
      key: 'current',
      id: '00000000-0000-4000-8000-000000000001',
      name: 'Viajera',
      createdAt: '2026-11-25T10:00:00.000Z',
      seenNotifications: [],
    });
    await db.meta.put({ key: 'x', value: '1', updatedAt: '2026-11-25T10:00:00.000Z' });
    await db.backups.put({
      id: 'b',
      createdAt: '2026-11-25T10:00:00.000Z',
      reason: 'manual',
      format: 'f',
      checksum: 'c',
      sizeBytes: 1,
      payload: '{}',
      label: '',
    });
    const copy = new FakeAccountCopy();
    await copy.save('ana', 't', 'plan', 1);
    const eraser = Injector.create({
      providers: [
        { provide: TravelerDb, useValue: db },
        { provide: AccountCopy, useValue: copy },
        { provide: DexieLocalDataEraser, useClass: DexieLocalDataEraser },
      ],
    }).get(DexieLocalDataEraser);
    await eraser.eraseAll();
    for (const table of db.tables) expect(await table.count()).toBe(0);
    expect(copy.parts()).toEqual([]);
    expect(localStorage.getItem('serbaros_tracker_multitrip_v4')).toBe('{"trips":[]}');
    localStorage.clear();
    db.close();
  });
});

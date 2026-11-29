import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { BookingsDbTables } from '@/shared/infrastructure/db/bookings-tables';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import type { TripId } from '@/shared/kernel/domain/ids';
import { fixtureUuid } from '../../testing/booking-fixtures';
import {
  bookingRepositoriesContract,
  sampleItem,
} from '../../testing/booking-repositories.contract';
import {
  InMemoryBookingGateRepository,
  InMemoryBookingItemRepository,
} from '../../testing/in-memory-bookings';
import { toBookingItemRecord } from './booking-record-mappers';
import {
  DexieBookingGateRepository,
  DexieBookingItemRepository,
} from './dexie-booking-repositories';

function dexie(factory: IDBFactory, name: string) {
  const db = new TravelerDb(name, { indexedDB: factory, IDBKeyRange });
  const injector = Injector.create({
    providers: [
      { provide: BookingsDbTables, useValue: db },
      { provide: DexieBookingGateRepository, useClass: DexieBookingGateRepository },
      { provide: DexieBookingItemRepository, useClass: DexieBookingItemRepository },
    ],
  });
  return {
    db,
    gates: injector.get(DexieBookingGateRepository),
    items: injector.get(DexieBookingItemRepository),
  };
}

let n = 0;

bookingRepositoriesContract('memoria', async () => {
  const gates = new InMemoryBookingGateRepository();
  const items = new InMemoryBookingItemRepository();
  return { gates, items, reopen: () => ({ gates, items }) };
});

bookingRepositoriesContract('Dexie (fake-indexeddb)', async () => {
  const factory = new IDBFactory();
  const name = `bookings-test-${++n}`;
  const { gates, items } = dexie(factory, name);
  return { gates, items, reopen: () => dexie(factory, name) };
});

describe('DexieBookingItemRepository', () => {
  it('guarda sourceKey en su índice y trata como ilegible lo que no cumple el esquema, sin borrarlo', async () => {
    const { db, items } = dexie(new IDBFactory(), 'bookings-invalid');
    const good = toBookingItemRecord(sampleItem(1));
    const tripId = fixtureUuid(1) as TripId;
    expect(
      await db.bookingItems.where('[tripId+sourceKey]').equals([tripId, good.sourceKey!]).count(),
    ).toBe(0);
    await db.bookingItems.put(good);
    expect(
      await db.bookingItems.where('[tripId+sourceKey]').equals([tripId, good.sourceKey!]).count(),
    ).toBe(1);
    const bad = [
      { ...good, id: 'bki_legacy' },
      { ...toBookingItemRecord(sampleItem(2)), data: { ...good.data, status: 'raro' } },
      { ...toBookingItemRecord(sampleItem(3)), data: { ...good.data, url: 'javascript:alert(1)' } },
      {
        ...toBookingItemRecord(sampleItem(4)),
        data: { ...good.data, cost: { amountMinor: 1, currency: 'GBP' } },
      },
    ];
    await db.bookingItems.bulkPut(bad);
    expect((await items.listByTrip(tripId)).map((i) => i.id)).toEqual([sampleItem(1).id]);
    expect(await db.bookingItems.count()).toBe(5);
  });
});

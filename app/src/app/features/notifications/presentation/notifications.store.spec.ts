import { TestBed } from '@angular/core/testing';
import { Clock } from '@/shared/kernel/application/clock';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SeenNotificationsStore, TripAlertSource } from '../application/notification-ports';
import { GetNotificationsQuery, MarkPendingAsSeen } from '../application/notification.use-cases';
import type { TripAlertInput } from '../domain/notification-policy';
import {
  InMemorySeenNotificationsStore,
  StaticTripAlertSource,
} from '../testing/notification-doubles';
import { NotificationsStore } from './notifications.store';

function makeTrips(pendingCount: number): TripAlertInput[] {
  return Array.from({ length: pendingCount }, (_, index) => ({
    tripId: `t${index + 1}`,
    title: `Viaje ${index + 1}`,
    startDate: null,
    pendingBookings: 1,
    hasOrigins: false,
    membersWithoutOrigin: 0,
    unconfirmedMembers: 0,
    history: [],
  }));
}

function setup(trips: TripAlertSource, seen = new InMemorySeenNotificationsStore()) {
  TestBed.configureTestingModule({
    providers: [
      { provide: TripAlertSource, useValue: trips },
      { provide: SeenNotificationsStore, useValue: seen },
      { provide: Clock, useValue: new FixedClock() },
      {
        provide: GetNotificationsQuery,
        useFactory: (t: TripAlertSource, s: SeenNotificationsStore, c: Clock) =>
          new GetNotificationsQuery(t, s, c),
        deps: [TripAlertSource, SeenNotificationsStore, Clock],
      },
      {
        provide: MarkPendingAsSeen,
        useFactory: (s: SeenNotificationsStore) => new MarkPendingAsSeen(s),
        deps: [SeenNotificationsStore],
      },
      NotificationsStore,
    ],
  });
  return { store: TestBed.inject(NotificationsStore), seen };
}

describe('NotificationsStore (m8)', () => {
  it('muestra el contador exacto hasta 9 y «9+» a partir de 10', async () => {
    const nine = setup(new StaticTripAlertSource(makeTrips(9)));
    await nine.store.refresh();
    expect(nine.store.unseen()).toBe(9);
    expect(nine.store.badge()).toBe('9');

    TestBed.resetTestingModule();
    const ten = setup(new StaticTripAlertSource(makeTrips(10)));
    await ten.store.refresh();
    expect(ten.store.unseen()).toBe(10);
    expect(ten.store.badge()).toBe('9+');
  });

  it('open() marca las pendientes como vistas y deja unseen a 0', async () => {
    const { store, seen } = setup(new StaticTripAlertSource(makeTrips(2)));
    await store.open();
    expect(store.view().pending).toHaveLength(2);
    expect(store.unseen()).toBe(0);
    expect(await seen.seen()).toEqual(new Set(['pend_t1_1', 'pend_t2_1']));
  });

  it('si falla la consulta al refrescar, vuelve a estado vacío sin lanzar', async () => {
    class FailingTripAlertSource extends TripAlertSource {
      async list(): Promise<readonly TripAlertInput[]> {
        throw new Error('fallo simulado');
      }
    }
    const { store } = setup(new FailingTripAlertSource());
    await expect(store.refresh()).resolves.toBeUndefined();
    expect(store.view()).toEqual({ hasTrips: false, pending: [], activity: [], unseen: 0 });
  });
});

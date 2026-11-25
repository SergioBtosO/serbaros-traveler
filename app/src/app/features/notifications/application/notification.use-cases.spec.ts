import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type { TripAlertInput } from '../domain/notification-policy';
import {
  InMemorySeenNotificationsStore,
  StaticTripAlertSource,
} from '../testing/notification-doubles';
import { GetNotificationsQuery, MarkPendingAsSeen } from './notification.use-cases';

const TRIP: TripAlertInput = {
  tripId: 't1',
  title: 'Eurotrip',
  startDate: '2026-12-01' as LocalDate,
  pendingBookings: 1,
  hasOrigins: false,
  membersWithoutOrigin: 0,
  unconfirmedMembers: 0,
  history: [],
};

describe('Casos de uso de notificaciones', () => {
  it('sin viajes: nada pendiente y nada sin ver', async () => {
    const view = await new GetNotificationsQuery(
      new StaticTripAlertSource([]),
      new InMemorySeenNotificationsStore(),
      new FixedClock(),
    ).execute();
    expect(view).toEqual({ hasTrips: false, pending: [], activity: [], unseen: 0 });
  });

  it('marca cuáles se han visto y cuenta las que no', async () => {
    const seen = new InMemorySeenNotificationsStore(['pend_t1_1']);
    const view = await new GetNotificationsQuery(
      new StaticTripAlertSource([TRIP]),
      seen,
      new FixedClock(),
    ).execute();
    expect(view.pending.map((n) => [n.key, n.seen])).toEqual([
      ['start_t1_2026-12-01', false],
      ['pend_t1_1', true],
    ]);
    expect(view.unseen).toBe(1);
  });

  it('MarkPendingAsSeen guarda las claves pendientes y deja el contador a 0', async () => {
    const seen = new InMemorySeenNotificationsStore();
    const query = new GetNotificationsQuery(
      new StaticTripAlertSource([TRIP]),
      seen,
      new FixedClock(),
    );
    await new MarkPendingAsSeen(seen).execute((await query.execute()).pending);
    expect((await query.execute()).unseen).toBe(0);
  });
});

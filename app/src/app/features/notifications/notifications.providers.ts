import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { Clock } from '@/shared/kernel/application/clock';
import { SeenNotificationsStore, TripAlertSource } from './application/notification-ports';
import { GetNotificationsQuery, MarkPendingAsSeen } from './application/notification.use-cases';
import { ProfileSeenNotificationsStore } from './infrastructure/profile-seen-notifications-store';
import { TripsAlertSource } from './infrastructure/trips-alert-source';
import { NotificationsStore } from './presentation/notifications.store';

/**
 * Composición DI de notifications (D-05: módulo de consulta interno, sin gateway en V1, C6).
 * Las alertas llegan por el ACL sobre trips (S03); bookings se suma en S05.
 */
export function provideNotificationsFeature(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: TripAlertSource, useClass: TripsAlertSource },
    { provide: SeenNotificationsStore, useClass: ProfileSeenNotificationsStore },
    {
      provide: GetNotificationsQuery,
      useFactory: (trips: TripAlertSource, seen: SeenNotificationsStore, clock: Clock) =>
        new GetNotificationsQuery(trips, seen, clock),
      deps: [TripAlertSource, SeenNotificationsStore, Clock],
    },
    {
      provide: MarkPendingAsSeen,
      useFactory: (seen: SeenNotificationsStore) => new MarkPendingAsSeen(seen),
      deps: [SeenNotificationsStore],
    },
    NotificationsStore,
  ]);
}

import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { Clock } from '@/shared/kernel/application/clock';
import { SeenNotificationsStore, TripAlertSource } from './application/notification-ports';
import { GetNotificationsQuery, MarkPendingAsSeen } from './application/notification.use-cases';
import { NoTripsYetAlertSource } from './infrastructure/no-trips-yet-alert-source';
import { ProfileSeenNotificationsStore } from './infrastructure/profile-seen-notifications-store';
import { NotificationsStore } from './presentation/notifications.store';

/**
 * Composición DI de notifications (D-05: módulo de consulta interno, sin gateway en V1, C6).
 * S03 cambia NoTripsYetAlertSource por el ACL sobre trips.
 */
export function provideNotificationsFeature(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: TripAlertSource, useClass: NoTripsYetAlertSource },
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

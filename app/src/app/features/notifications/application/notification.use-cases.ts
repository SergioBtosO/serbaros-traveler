import type { Clock } from '@/shared/kernel/application/clock';
import {
  buildActivity,
  buildPendingNotifications,
  countUnseen,
  type ActivityItem,
  type PendingNotification,
} from '../domain/notification-policy';
import type { SeenNotificationsStore, TripAlertSource } from './notification-ports';

export interface PendingView extends PendingNotification {
  readonly seen: boolean;
}

/** Vista de Notificaciones (P06): pendientes con su marca de vista, actividad y número sin ver. */
export interface NotificationsView {
  readonly hasTrips: boolean;
  readonly pending: readonly PendingView[];
  readonly activity: readonly ActivityItem[];
  readonly unseen: number;
}

/** Consulta GetNotificationsQuery (RN-66, RN-67). */
export class GetNotificationsQuery {
  constructor(
    private readonly trips: TripAlertSource,
    private readonly seenStore: SeenNotificationsStore,
    private readonly clock: Clock,
  ) {}

  async execute(): Promise<NotificationsView> {
    const [trips, seen] = await Promise.all([this.trips.list(), this.seenStore.seen()]);
    const pending = buildPendingNotifications(trips, this.clock.today());
    return {
      hasTrips: trips.length > 0,
      pending: pending.map((n) => ({ ...n, seen: seen.has(n.key) })),
      activity: buildActivity(trips),
      unseen: countUnseen(pending, seen),
    };
  }
}

/** Comando MarkPendingAsSeen (RN-67): al abrir Notificaciones, todas las pendientes quedan vistas. */
export class MarkPendingAsSeen {
  constructor(private readonly seenStore: SeenNotificationsStore) {}

  execute(pending: readonly PendingNotification[]): Promise<void> {
    return this.seenStore.markSeen(pending.map((n) => n.key));
  }
}

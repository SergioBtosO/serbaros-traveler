import { daysBetween, type Instant, type LocalDate } from '@/shared/kernel/domain/time';

/** Lo que la política necesita saber de cada viaje (RN-66). Llega por el puerto TripAlertSource. */
export interface TripAlertInput {
  readonly tripId: string;
  readonly title: string;
  readonly startDate: LocalDate | null;
  readonly pendingBookings: number;
  readonly hasOrigins: boolean;
  readonly membersWithoutOrigin: number;
  readonly unconfirmedMembers: number;
  /** Bitácora del viaje, de la más reciente a la más antigua (RN-10). */
  readonly history: readonly ActivityInput[];
}

export interface ActivityInput {
  readonly message: string;
  readonly category: string;
  readonly at: Instant;
}

/** Destino interno de una notificación pendiente (deep link, J24). */
export type NotificationTarget = 'agenda' | 'booking' | 'groups' | 'members';

export interface PendingNotification {
  /** Clave estable, compatible con `seenNotifications` del legacy (RN-67). */
  readonly key: string;
  readonly kind:
    'trip-starting' | 'pending-bookings' | 'members-without-origin' | 'unconfirmed-members';
  readonly tripId: string;
  readonly target: NotificationTarget;
  readonly text: string;
}

export interface ActivityItem extends ActivityInput {
  readonly tripId: string;
  readonly tripTitle: string;
}

/** Días antes del inicio en que se avisa de que un viaje empieza (RN-66). */
export const TRIP_START_WINDOW_DAYS = 30;
/** Entradas de bitácora por viaje y total de la actividad reciente (RN-66). */
export const ACTIVITY_PER_TRIP = 15;
export const ACTIVITY_MAX = 30;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Notificaciones pendientes (RN-66, `buildNotifications` del legacy): viaje que empieza en 0–30 días,
 * reservas pendientes, personas sin origen (solo si el viaje tiene orígenes) e integrantes sin confirmar.
 */
export function buildPendingNotifications(
  trips: readonly TripAlertInput[],
  today: LocalDate,
): PendingNotification[] {
  const pending: PendingNotification[] = [];
  for (const trip of trips) {
    const title = trip.title || 'Viaje';
    if (trip.startDate) {
      const days = daysBetween(today, trip.startDate);
      if (days >= 0 && days <= TRIP_START_WINDOW_DAYS) {
        pending.push({
          key: `start_${trip.tripId}_${trip.startDate}`,
          kind: 'trip-starting',
          tripId: trip.tripId,
          target: 'agenda',
          text:
            days === 0
              ? `${title} empieza hoy`
              : `${title} empieza en ${plural(days, 'día', 'días')}`,
        });
      }
    }
    if (trip.pendingBookings > 0) {
      pending.push({
        key: `pend_${trip.tripId}_${trip.pendingBookings}`,
        kind: 'pending-bookings',
        tripId: trip.tripId,
        target: 'booking',
        text: `${plural(trip.pendingBookings, 'reserva pendiente', 'reservas pendientes')} en ${title}`,
      });
    }
    const noHome = trip.hasOrigins ? trip.membersWithoutOrigin : 0;
    if (noHome > 0) {
      pending.push({
        key: `nohome_${trip.tripId}_${noHome}`,
        kind: 'members-without-origin',
        tripId: trip.tripId,
        target: 'groups',
        text: `${plural(noHome, 'persona sin origen', 'personas sin origen')} en ${title}`,
      });
    }
    if (trip.unconfirmedMembers > 0) {
      pending.push({
        key: `trvpend_${trip.tripId}_${trip.unconfirmedMembers}`,
        kind: 'unconfirmed-members',
        tripId: trip.tripId,
        target: 'members',
        text: `${plural(trip.unconfirmedMembers, 'integrante sin confirmar', 'integrantes sin confirmar')} en ${title}`,
      });
    }
  }
  return pending;
}

/** Actividad reciente (RN-66): 15 entradas por viaje, ordenadas por fecha, 30 como máximo. */
export function buildActivity(trips: readonly TripAlertInput[]): ActivityItem[] {
  return trips
    .flatMap((trip) =>
      trip.history
        .slice(0, ACTIVITY_PER_TRIP)
        .map((entry) => ({ ...entry, tripId: trip.tripId, tripTitle: trip.title || 'Viaje' })),
    )
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, ACTIVITY_MAX);
}

/** Pendientes que el Viajero aún no ha visto (badge de la campana, RN-67). */
export function countUnseen(
  pending: readonly PendingNotification[],
  seen: ReadonlySet<string>,
): number {
  return pending.filter((n) => !seen.has(n.key)).length;
}

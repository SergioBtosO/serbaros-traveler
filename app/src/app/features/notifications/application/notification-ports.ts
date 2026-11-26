import type { TripAlertInput } from '../domain/notification-policy';

/**
 * Puerto de salida: lo que la política de notificaciones necesita de cada viaje (RN-66).
 * Adaptador: TripsAlertSource, ACL sobre la public-api de trips (S03); bookings se suma en S05.
 */
export abstract class TripAlertSource {
  abstract list(): Promise<readonly TripAlertInput[]>;
}

/**
 * Puerto de salida: notificaciones ya vistas por el Viajero (RN-67). Viven en el perfil (C1), así que
 * el adaptador es un ACL sobre la public-api de profile.
 */
export abstract class SeenNotificationsStore {
  abstract seen(): Promise<ReadonlySet<string>>;
  abstract markSeen(pendingKeys: readonly string[]): Promise<void>;
}

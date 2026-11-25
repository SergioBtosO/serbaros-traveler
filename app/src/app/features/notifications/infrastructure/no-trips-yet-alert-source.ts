import { Injectable } from '@angular/core';
import { TripAlertSource } from '../application/notification-ports';
import type { TripAlertInput } from '../domain/notification-policy';

/**
 * Adaptador provisional de S02: todavía no existe la feature trips (S03), así que no hay viajes de los
 * que avisar. Se sustituye en notifications.providers.ts por el ACL sobre la public-api de trips.
 */
@Injectable()
export class NoTripsYetAlertSource extends TripAlertSource {
  async list(): Promise<readonly TripAlertInput[]> {
    return [];
  }
}

import { Injectable } from '@angular/core';
import { TripMetricsSource } from '../application/trip-metrics-source';
import type { TripMetrics } from '../domain/dashboard-summary';

/**
 * Adaptador provisional de S02: todavía no existe la feature trips (S03), así que no hay viajes.
 * Se sustituye en reporting.providers.ts por el adaptador ACL sobre la public-api de trips.
 */
@Injectable()
export class NoTripsYetMetricsSource extends TripMetricsSource {
  async list(): Promise<readonly TripMetrics[]> {
    return [];
  }
}

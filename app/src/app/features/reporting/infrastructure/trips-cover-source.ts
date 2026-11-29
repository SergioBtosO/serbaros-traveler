import { Injectable, inject } from '@angular/core';
import { GetTripCoverQuery } from '@/features/trips/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { TripCoverSource } from '../application/trip-cover-source';

/** Adaptador ACL de TripCoverSource sobre la public-api de trips (DR-07). */
@Injectable()
export class TripsCoverSource extends TripCoverSource {
  private readonly query = inject(GetTripCoverQuery);

  cover(tripId: string): Promise<Blob | null> {
    return this.query.byId(tripId as TripId);
  }
}

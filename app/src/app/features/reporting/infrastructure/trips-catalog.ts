import { Injectable, inject } from '@angular/core';
import { DeleteTrip, DuplicateTrip, GetTripQuery } from '@/features/trips/public-api';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { TripCatalog, type TripActionOutcome } from '../application/trip-card-actions';

/** Adaptador ACL de TripCatalog sobre la public-api de trips (DR-07). */
@Injectable()
export class TripsCatalog extends TripCatalog {
  private readonly duplicateTrip = inject(DuplicateTrip);
  private readonly deleteTrip = inject(DeleteTrip);
  private readonly getTrip = inject(GetTripQuery);

  async duplicate(tripId: string): Promise<TripActionOutcome> {
    const result = await this.duplicateTrip.execute(tripId as TripId);
    return result.ok ? { ok: true, title: result.value.definition.title } : failure(result.error);
  }

  async remove(tripId: string): Promise<TripActionOutcome> {
    const title = (await this.getTrip.execute(tripId as TripId))?.definition.title ?? 'Viaje';
    const result = await this.deleteTrip.execute(tripId as TripId);
    return result.ok ? { ok: true, title } : failure(result.error);
  }
}

const failure = (error: DomainError): TripActionOutcome => ({
  ok: false,
  code: error.code,
  message: error.message,
});

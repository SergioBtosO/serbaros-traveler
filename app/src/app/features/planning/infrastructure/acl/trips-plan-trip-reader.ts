import { Injectable, inject } from '@angular/core';
import { GetTripQuery } from '@/features/trips/public-api';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { TripId } from '@/shared/kernel/domain/ids';
import { PlanTripReader } from '../../application/plan-trip-reader';

/** Adaptador ACL de planning sobre la public-api de trips (DR-07): la moneda base del viaje. */
@Injectable()
export class TripsPlanTripReader extends PlanTripReader {
  private readonly getTrip = inject(GetTripQuery);

  async baseCurrency(tripId: TripId): Promise<Currency | null> {
    return (await this.getTrip.execute(tripId))?.definition.baseCurrency ?? null;
  }
}

import type { GetTripQuery } from '@/features/trips/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { TripMemberNames, type TripMemberName } from '../../application/access-ports';

/** Adaptador ACL de `TripMemberNames` sobre trips: solo id y nombre. */
export class TripsMemberNames extends TripMemberNames {
  constructor(private readonly getTrip: GetTripQuery) {
    super();
  }

  async of(tripId: TripId): Promise<readonly TripMemberName[] | null> {
    const trip = await this.getTrip.execute(tripId);
    return trip?.members.map(({ id, name }) => ({ id, name })) ?? null;
  }
}

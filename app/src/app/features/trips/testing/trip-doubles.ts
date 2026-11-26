import type { StopId, TravelerProfileId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import {
  CurrentTravelerReader,
  type CurrentTraveler,
} from '../application/current-traveler-reader';
import { TripDependents } from '../application/trip-dependents';

export const SAMPLE_TRAVELER: CurrentTraveler = {
  id: '00000000-0000-4000-8000-000000000001' as TravelerProfileId,
  name: 'Viajera de prueba',
};

/** Doble de CurrentTravelerReader con un Viajero fijo (o ninguno). */
export class FixedCurrentTravelerReader extends CurrentTravelerReader {
  constructor(public traveler: CurrentTraveler | null = SAMPLE_TRAVELER) {
    super();
  }
  async current(): Promise<CurrentTraveler | null> {
    return this.traveler;
  }
}

/** Doble de TripDependents que registra las llamadas. `failOn` lanza para probar el rollback. */
export class RecordingTripDependents extends TripDependents {
  readonly copies: { from: TripId; to: TripId; at: Instant }[] = [];
  readonly removed: TripId[] = [];
  failOn: 'copy' | 'remove' | null = null;
  stopIdMap: ReadonlyMap<StopId, StopId> = new Map();

  async copy(from: TripId, to: TripId, at: Instant): Promise<ReadonlyMap<StopId, StopId>> {
    if (this.failOn === 'copy') throw new DOMException('Cuota superada', 'QuotaExceededError');
    this.copies.push({ from, to, at });
    return this.stopIdMap;
  }

  async remove(tripId: TripId): Promise<void> {
    if (this.failOn === 'remove') throw new DOMException('Bloqueado', 'InvalidStateError');
    this.removed.push(tripId);
  }
}

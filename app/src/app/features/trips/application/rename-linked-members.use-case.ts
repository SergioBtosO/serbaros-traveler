import type { Clock } from '@/shared/kernel/application/clock';
import { touch } from '@/shared/kernel/domain/entity-metadata';
import type { TravelerProfileId } from '@/shared/kernel/domain/ids';
import { renameLinkedMembers } from '../domain/trip';
import type { UploadedTrips } from '@/shared/kernel/application/uploaded-trips';
import type { TripRepository } from './trip-repository';

/**
 * Propaga el nuevo nombre del Viajero a todos los integrantes (`Member`) enlazados con su
 * `travelerProfileId` en los viajes guardados (RN-65). Solo escribe los viajes modificados,
 * subiendo su `meta.version` para respetar el control optimista (O2).
 */
export class RenameLinkedMembers {
  constructor(
    private readonly trips: TripRepository,
    private readonly clock: Clock,
    private readonly uploads: Pick<UploadedTrips, 'isReadOnly'> | null = null,
  ) {}

  async execute(profileId: TravelerProfileId, name: string): Promise<void> {
    const all = await this.trips.list();
    const at = this.clock.now();
    for (const trip of all) {
      // El original de un viaje subido se conserva como estaba (`D-94`).
      if (this.uploads?.isReadOnly(trip.id)) continue;
      const updated = renameLinkedMembers(trip, profileId, name);
      if (updated !== trip) {
        await this.trips.save({ ...updated, meta: touch(trip.meta, at) });
      }
    }
  }
}

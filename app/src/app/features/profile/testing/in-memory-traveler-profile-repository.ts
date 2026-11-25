import { TravelerProfileRepository } from '../application/traveler-profile-repository';
import type { TravelerProfile } from '../domain/traveler-profile';

/** Doble en memoria de TravelerProfileRepository. `failWrites` simula IndexedDB bloqueado o lleno. */
export class InMemoryTravelerProfileRepository extends TravelerProfileRepository {
  constructor(
    public profile: TravelerProfile | null = null,
    public failWrites = false,
  ) {
    super();
  }

  async get(): Promise<TravelerProfile | null> {
    return this.profile;
  }

  async save(profile: TravelerProfile): Promise<void> {
    if (this.failWrites) throw new DOMException('Cuota superada', 'QuotaExceededError');
    this.profile = profile;
  }

  async delete(): Promise<void> {
    if (this.failWrites) throw new DOMException('Bloqueado', 'InvalidStateError');
    this.profile = null;
  }
}

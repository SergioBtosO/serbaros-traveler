import { TravelerProfileRepository } from '../application/traveler-profile-repository';
import type { TravelerProfile } from '../domain/traveler-profile';

/**
 * Doble en memoria de TravelerProfileRepository. `failWrites` simula IndexedDB lleno o bloqueado al
 * escribir; `failReads`, IndexedDB no disponible al leer (modo privado, VersionError).
 */
export class InMemoryTravelerProfileRepository extends TravelerProfileRepository {
  constructor(
    public profile: TravelerProfile | null = null,
    public failWrites = false,
    public failReads = false,
  ) {
    super();
  }

  async get(): Promise<TravelerProfile | null> {
    if (this.failReads) throw new DOMException('No disponible', 'UnknownError');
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

import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { renameTraveler, type TravelerProfile } from '../domain/traveler-profile';
import { PROFILE_ERRORS } from './profile-errors';
import type { TravelerProfileRepository } from './traveler-profile-repository';

/**
 * Comando RenameTraveler (RN-65). La propagación del nombre a las fichas de integrante con el mismo
 * `viajeroId` llega en S03 con trips, mediante el puerto ACL `LinkedMemberRenamer`.
 */
export class RenameTraveler {
  constructor(private readonly profiles: TravelerProfileRepository) {}

  async execute(name: string): Promise<Result<TravelerProfile, DomainError>> {
    let current: TravelerProfile | null;
    try {
      current = await this.profiles.get();
    } catch (cause) {
      return err(PROFILE_ERRORS.unavailable(cause));
    }
    if (!current) return err(PROFILE_ERRORS.notStarted());
    const renamed = renameTraveler(current, name);
    if (!renamed.ok) return renamed;
    try {
      await this.profiles.save(renamed.value);
    } catch (cause) {
      return err(PROFILE_ERRORS.notPersisted(cause));
    }
    return ok(renamed.value);
  }
}

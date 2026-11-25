import type { Clock } from '@/shared/kernel/application/clock';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import {
  createTravelerProfile,
  type TravelerId,
  type TravelerProfile,
} from '../domain/traveler-profile';
import { PROFILE_ERRORS } from './profile-errors';
import type { TravelerProfileRepository } from './traveler-profile-repository';

/** Comando StartAsTraveler (J01): crea el perfil con el nombre escrito en la portada. */
export class StartAsTraveler {
  constructor(
    private readonly profiles: TravelerProfileRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(name: string): Promise<Result<TravelerProfile, DomainError>> {
    try {
      if (await this.profiles.get()) return err(PROFILE_ERRORS.alreadyStarted());
    } catch (cause) {
      return err(PROFILE_ERRORS.unavailable(cause));
    }
    const created = createTravelerProfile(this.ids.next() as TravelerId, name, this.clock.now());
    if (!created.ok) return created;
    try {
      await this.profiles.save(created.value);
    } catch (cause) {
      return err(PROFILE_ERRORS.notPersisted(cause));
    }
    return ok(created.value);
  }
}

import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { markNotificationsSeen, type TravelerProfile } from '../domain/traveler-profile';
import { PROFILE_ERRORS } from './profile-errors';
import type { TravelerProfileRepository } from './traveler-profile-repository';

/** Comando MarkNotificationsSeen (RN-67): al abrir Notificaciones, las pendientes quedan vistas. */
export class MarkNotificationsSeen {
  constructor(private readonly profiles: TravelerProfileRepository) {}

  async execute(pendingKeys: readonly string[]): Promise<Result<TravelerProfile, DomainError>> {
    let current: TravelerProfile | null;
    try {
      current = await this.profiles.get();
    } catch (cause) {
      return err(PROFILE_ERRORS.unavailable(cause));
    }
    if (!current) return err(PROFILE_ERRORS.notStarted());
    const updated = markNotificationsSeen(current, pendingKeys);
    try {
      await this.profiles.save(updated);
    } catch (cause) {
      return err(PROFILE_ERRORS.notPersisted(cause));
    }
    return ok(updated);
  }
}

import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { PROFILE_ERRORS } from './profile-errors';
import type { TravelerProfileRepository } from './traveler-profile-repository';

/**
 * Comando SignOut (D-20, RN-68): borra solo el perfil del Viajero. Los viajes se quedan en el
 * dispositivo y basta con volver a escribir el nombre. La confirmación la pide la presentación (D-21).
 */
export class SignOut {
  constructor(private readonly profiles: TravelerProfileRepository) {}

  async execute(): Promise<Result<void, DomainError>> {
    try {
      await this.profiles.delete();
    } catch (cause) {
      return err(PROFILE_ERRORS.notPersisted(cause));
    }
    return ok(undefined);
  }
}

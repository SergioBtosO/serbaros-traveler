import { isUuid } from '@/shared/kernel/domain/id';
import { parseInstant } from '@/shared/kernel/domain/time';
import { parseTravelerName, type TravelerId } from '../domain/traveler-profile';
import type { TravelerProfileRepository } from './traveler-profile-repository';

/** Error de RestoreTravelerProfile cuando el perfil del respaldo no es válido. */
export class InvalidProfileError extends Error {
  override readonly name = 'InvalidProfileError';
  constructor(readonly code: string) {
    super(code);
  }
}

export interface RestoredProfileInput {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
  readonly seenNotifications: readonly string[];
}

/**
 * Comando interno RestoreTravelerProfile (data-portability, `RestoreBackup`, m9 de la segunda opinión
 * de S03): valida el perfil de un respaldo local y lo guarda, sustituyendo al actual. Se llama dentro
 * de la transacción del importador: lanza si no es válido, para deshacerla.
 */
export class RestoreTravelerProfile {
  constructor(private readonly profiles: TravelerProfileRepository) {}

  async execute(input: RestoredProfileInput): Promise<void> {
    const name = parseTravelerName(input.name);
    const createdAt = parseInstant(input.createdAt);
    if (!isUuid(input.id)) throw new InvalidProfileError('PROFILE_ID_INVALID');
    if (!name.ok) throw new InvalidProfileError(name.error.code);
    if (!createdAt) throw new InvalidProfileError('PROFILE_CREATED_AT_INVALID');
    await this.profiles.save({
      id: input.id as TravelerId,
      name: name.value,
      createdAt,
      seenNotifications: input.seenNotifications.filter((k) => typeof k === 'string'),
    });
  }
}

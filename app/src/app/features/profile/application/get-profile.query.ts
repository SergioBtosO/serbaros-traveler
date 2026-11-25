import type { TravelerProfile } from '../domain/traveler-profile';
import type { TravelerProfileRepository } from './traveler-profile-repository';

/** Consulta: perfil del Viajero de este dispositivo, o `null` si no hay. */
export class GetProfileQuery {
  constructor(private readonly profiles: TravelerProfileRepository) {}

  execute(): Promise<TravelerProfile | null> {
    return this.profiles.get();
  }
}

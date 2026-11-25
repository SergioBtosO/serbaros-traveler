import type { TravelerProfile } from '../domain/traveler-profile';

/**
 * Puerto de salida del perfil local (hexagonal-architecture §4). Adaptador V1:
 * DexieTravelerProfileRepository. Futuro: API + OIDC (V2). Asíncrono: el perfil no se necesita
 * antes del primer pintado (a diferencia del tema).
 */
export abstract class TravelerProfileRepository {
  /** Perfil guardado, o `null` si el Viajero aún no ha empezado o cerró sesión. */
  abstract get(): Promise<TravelerProfile | null>;
  abstract save(profile: TravelerProfile): Promise<void>;
  /** Borra solo el perfil (D-20): los viajes se quedan. */
  abstract delete(): Promise<void>;
}

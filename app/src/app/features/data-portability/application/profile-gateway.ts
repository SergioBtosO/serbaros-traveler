import type { PortableProfile } from '../domain/portable-trip';

/**
 * Puerto de salida hacia el perfil del Viajero (ACL sobre `profile`). Migrar el perfil legacy solo
 * crea el perfil si no existe ninguno: un perfil V1 existente **nunca** se sobrescribe (D-24).
 */
export abstract class ProfileGateway {
  abstract current(): Promise<PortableProfile | null>;
  /** Crea el perfil. Devuelve `false` (sin escribir) si ya hay uno. */
  abstract createIfAbsent(profile: PortableProfile): Promise<boolean>;
  /** Solo para `RestoreBackup`, tras guardar un snapshot del estado actual. */
  abstract replace(profile: PortableProfile): Promise<void>;
}

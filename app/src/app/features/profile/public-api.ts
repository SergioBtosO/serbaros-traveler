/**
 * Contrato público de profile para otras features (DR-07). Solo se usa desde su infrastructure o
 * sus *.providers.ts (adaptadores ACL).
 * - Tipos de lectura: ThemeName (el mapa en S04) y TravelerProfile.
 * - Casos de uso que otras features invocan por ACL: notifications lee y marca las vistas (RN-67);
 *   data-portability lee el perfil (respaldo) y lo restaura dentro de su transacción (m9).
 */
export type { ThemeName } from './domain/theme';
export type { TravelerProfile } from './domain/traveler-profile';
export { GetProfileQuery } from './application/get-profile.query';
export { MarkNotificationsSeen } from './application/mark-notifications-seen.use-case';
export {
  InvalidProfileError,
  RestoreTravelerProfile,
} from './application/restore-traveler-profile.use-case';

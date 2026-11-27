import { LEGACY_KEYS, type LegacyKey } from './legacy-storage-reader';

/**
 * Claves legacy de viajes y mapas que se borran tras exportar el volcado (D-37).
 * El tema (`serbaros_traveler_theme_v1`) y el perfil (`serbaros_traveler_profile_v1`) NO se borran.
 */
export const LEGACY_ERASABLE_KEYS: readonly LegacyKey[] = [
  LEGACY_KEYS.multitripV4,
  LEGACY_KEYS.savedMapV3,
  LEGACY_KEYS.savedMapV2,
];

/**
 * Puerto de salida (D-37): borra únicamente las claves legacy de viajes y mapas.
 * Adaptador V1: `BrowserLegacyStorageEraser` (`localStorage`, DR-13).
 */
export abstract class LegacyStorageEraser {
  abstract eraseTripKeys(): Promise<readonly LegacyKey[]>;
}

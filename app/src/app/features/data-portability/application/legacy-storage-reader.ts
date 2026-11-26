/** Claves legacy de `localStorage` (AGENTS.md, «Datos, migraciones y privacidad»). */
export const LEGACY_KEYS = {
  multitripV4: 'serbaros_tracker_multitrip_v4',
  savedMapV3: 'geotracker_saved_map_v3',
  savedMapV2: 'geotracker_saved_map_v2',
  profileV1: 'serbaros_traveler_profile_v1',
  themeV1: 'serbaros_traveler_theme_v1',
} as const;

export type LegacyKey = (typeof LEGACY_KEYS)[keyof typeof LEGACY_KEYS];

/** Orden fijo de lectura y de checksum. */
export const LEGACY_KEY_ORDER: readonly LegacyKey[] = [
  LEGACY_KEYS.multitripV4,
  LEGACY_KEYS.savedMapV3,
  LEGACY_KEYS.savedMapV2,
  LEGACY_KEYS.profileV1,
  LEGACY_KEYS.themeV1,
];

/** Valor crudo de cada clave legacy (`null` si no existe). Nunca se interpreta aquí. */
export type LegacyStorageSnapshot = Readonly<Record<LegacyKey, string | null>>;

/**
 * Puerto de salida: lee las claves legacy **en solo lectura** (hexagonal §4, ADR-005). No expone
 * ninguna operación de escritura ni de borrado: las claves legacy no se tocan (ADR-005, D-26).
 * Adaptador V1: `BrowserLegacyStorageReader` (`localStorage`, DR-13).
 */
export abstract class LegacyStorageReader {
  abstract read(): Promise<LegacyStorageSnapshot>;
}

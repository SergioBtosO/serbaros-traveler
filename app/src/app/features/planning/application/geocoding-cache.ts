import type { PlaceCandidate } from './geocoder';

/** Vigencia máxima de las entradas de Nominatim en IndexedDB: 30 días (ADR-015, D-12). */
export const GEOCODING_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Puerto de salida para caché persistente de geocodificación (ADR-015, TV1-038b).
 * Vive en `application` sin depender de Dexie ni de Cache API.
 */
export abstract class GeocodingCache {
  abstract get(queryKey: string): Promise<readonly PlaceCandidate[] | null>;
  abstract set(queryKey: string, results: readonly PlaceCandidate[]): Promise<void>;
}

import { normalizeForComparison } from '@/shared/kernel/domain/text';
import { Geocoder, type GeocoderScope, type PlaceCandidate } from '../../application/geocoder';
import type { GeocodingCache } from '../../application/geocoding-cache';
import type { NominatimFeatureGate } from './nominatim-feature-gate';
import { NOMINATIM_LIMIT, NominatimGeocoder } from './nominatim-geocoder';
import { searchPopularCities } from './popular-cities-geocoder';

export const nominatimCacheKey = (query: string): string =>
  `${normalizeForComparison(query)}|es|${NOMINATIM_LIMIT}`;

/**
 * Adaptador de `Geocoder` (hexagonal-architecture §4): la lista rápida sin conexión mientras se escribe
 * y Nominatim al pulsar «Buscar», con caché persistente de 30 días en IndexedDB y kill switch remoto
 * (`/config/features.json`, ADR-015, TV1-038b). Un proxy propio lo sustituirá en V2.
 */
export class CompositeGeocoder extends Geocoder {
  private readonly online = new NominatimGeocoder();

  constructor(
    private readonly persistentCache?: GeocodingCache,
    private readonly featureGate?: NominatimFeatureGate,
  ) {
    super();
  }

  async search(query: string, scope: GeocoderScope): Promise<readonly PlaceCandidate[]> {
    if (scope === 'popular') return searchPopularCities(query);

    const key = nominatimCacheKey(query);
    if (this.persistentCache) {
      try {
        const cached = await this.persistentCache.get(key);
        if (cached) return cached;
      } catch {
        /* Si IndexedDB falla, continuamos con la red */
      }
    }

    if (this.featureGate && !(await this.featureGate.isEnabled())) {
      throw new Error('NOMINATIM_DISABLED');
    }

    const places = await this.online.search(query);
    if (this.persistentCache) {
      try {
        await this.persistentCache.set(key, places);
      } catch {
        /* Caché best-effort: no bloquea la búsqueda */
      }
    }
    return places;
  }
}

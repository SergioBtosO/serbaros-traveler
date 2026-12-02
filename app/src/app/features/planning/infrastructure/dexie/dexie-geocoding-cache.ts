import { inject, Injectable } from '@angular/core';
import { Clock } from '@/shared/kernel/application/clock';
import { PlanningDbTables } from '@/shared/infrastructure/db/planning-tables';
import type { PlaceCandidate } from '../../application/geocoder';
import { GEOCODING_CACHE_TTL_MS, GeocodingCache } from '../../application/geocoding-cache';

/**
 * Caché persistente en IndexedDB (`geocodeCache`, Dexie v7) con TTL de 30 días (ADR-015, D-12).
 * Purga entradas caducadas al leer o escribir; si IndexedDB no está disponible degrada sin romper la búsqueda.
 */
@Injectable()
export class DexieGeocodingCache extends GeocodingCache {
  private readonly tables = inject(PlanningDbTables);
  private readonly clock = inject(Clock);

  override async get(queryKey: string): Promise<readonly PlaceCandidate[] | null> {
    const now = Date.parse(this.clock.now());
    const entry = await this.tables.geocodeCache.get(queryKey);
    if (!entry) return null;
    if (entry.expiresAt <= now) {
      await this.tables.geocodeCache.delete(queryKey);
      return null;
    }
    return entry.results;
  }

  override async set(queryKey: string, results: readonly PlaceCandidate[]): Promise<void> {
    const now = Date.parse(this.clock.now());
    await this.tables.geocodeCache.put({
      queryKey,
      results,
      expiresAt: now + GEOCODING_CACHE_TTL_MS,
    });
    await this.tables.geocodeCache.where('expiresAt').belowOrEqual(now).delete();
  }
}

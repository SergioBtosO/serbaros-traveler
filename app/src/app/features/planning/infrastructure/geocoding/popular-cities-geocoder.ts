import { normalizeForComparison } from '@/shared/kernel/domain/text';
import type { PlaceCandidate } from '../../application/geocoder';
import { POPULAR_CITIES } from './popular-cities';

/** Sugerencias de la lista rápida (legacy l. 7470: 8 como máximo). */
export const POPULAR_LIMIT = 8;

/**
 * Busca en la lista rápida, sin red (legacy `input` de `#city-search`): por nombre de la ciudad o del
 * país, sin tildes ni mayúsculas.
 */
export function searchPopularCities(
  query: string,
  cities: readonly PlaceCandidate[] = POPULAR_CITIES,
): readonly PlaceCandidate[] {
  const q = normalizeForComparison(query);
  if (!q) return [];
  return cities
    .filter(
      (c) =>
        normalizeForComparison(c.name).includes(q) ||
        normalizeForComparison(c.countryNameEs).includes(q),
    )
    .slice(0, POPULAR_LIMIT);
}

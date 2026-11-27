import { geoContains } from 'd3-geo';
import type { GeoPoint } from '@/shared/kernel/domain/geo-point';
import { normalizeForComparison } from '@/shared/kernel/domain/text';
import { countryNameEs } from '../../domain/country-names-es';
import type { CountryShape } from './world-atlas';

export interface LocatablePlace {
  readonly countryNameEs: string;
  readonly countryNameEn: string;
  readonly point: GeoPoint;
}

/**
 * País del atlas de un lugar (legacy `findCountryForCity`, l. 6912): primero por el nombre del país en
 * español o en inglés; si no coincide, por geometría (el país que contiene el punto). `null` si el
 * punto cae en el mar o en un territorio que el atlas 110m no tiene.
 */
export function locateCountry(
  countries: readonly CountryShape[],
  place: LocatablePlace,
): CountryShape | null {
  const es = normalizeForComparison(place.countryNameEs);
  const en = normalizeForComparison(place.countryNameEn);
  const byName = countries.find(
    (c) =>
      (es && normalizeForComparison(countryNameEs(c.nameEn)) === es) ||
      (en && normalizeForComparison(c.nameEn) === en),
  );
  if (byName) return byName;
  const point: [number, number] = [place.point.lon, place.point.lat];
  return countries.find((c) => geoContains(c.feature, point)) ?? null;
}

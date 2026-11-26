import { domainError, type DomainError } from './domain-error';
import { err, ok, type Result } from './result';

/** Coordenadas WGS84: lat ∈ [-90, 90] y lon ∈ [-180, 180] (domain-model §3). */
export interface GeoPoint {
  readonly lat: number;
  readonly lon: number;
}

export function geoPoint(lat: number, lon: number): Result<GeoPoint, DomainError> {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return err(domainError('GEO_LAT_OUT_OF_RANGE', 'La latitud debe estar entre -90 y 90'));
  }
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    return err(domainError('GEO_LON_OUT_OF_RANGE', 'La longitud debe estar entre -180 y 180'));
  }
  return ok({ lat, lon });
}

/** Radio terrestre medio del legacy (`getGeoDistanceRadians(…) * 6371`). */
export const EARTH_RADIUS_KM = 6371;

/** Distancia de círculo máximo (Haversine) en km. Se calcula en el dominio, no en el motor del mapa. */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const rad = (deg: number): number => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

import type { GeoPoint } from '@/shared/kernel/domain/geo-point';

export interface CityCandidate {
  readonly name: string;
  readonly countryNameEs: string;
  readonly point: GeoPoint;
}

export interface CitySearchResponse {
  readonly scope: 'popular' | 'world';
  readonly status: 'idle' | 'loading' | 'done' | 'degraded' | 'error';
  readonly results: readonly CityCandidate[];
}

/** Puerto de salida de trips para buscar ciudades (lista local + Nominatim) sin acoplarse a planning. */
export abstract class TripCitySearch {
  abstract search(query: string, scope: 'popular' | 'world'): Promise<CitySearchResponse>;
}

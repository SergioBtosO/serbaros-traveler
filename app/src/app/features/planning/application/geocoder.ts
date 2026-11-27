import type { GeoPoint } from '@/shared/kernel/domain/geo-point';

/** Lugar encontrado por el geocodificador, aún sin país del atlas (eso lo resuelve el mapa). */
export interface PlaceCandidate {
  readonly name: string;
  /** País en español (las ciudades populares y Nominatim con `accept-language=es`). */
  readonly countryNameEs: string;
  /** País en inglés si se conoce; si no, el mismo texto que en español (como el legacy). */
  readonly countryNameEn: string;
  readonly point: GeoPoint;
}

/**
 * Dónde buscar (legacy, l. 7470–7500): `popular`, la lista rápida sin conexión mientras se escribe;
 * `world`, todo el mundo en Nominatim, solo al pulsar «Buscar» o Enter (política de OSMF: nada de
 * autocompletar contra su servidor).
 */
export type GeocoderScope = 'popular' | 'world';

/**
 * Puerto de salida: buscar lugares (hexagonal-architecture §4). Adaptador V1: `CompositeGeocoder`
 * con `PopularCitiesGeocoder` (offline) y `NominatimGeocoder`. Lanza si el servicio no responde.
 */
export abstract class Geocoder {
  abstract search(query: string, scope: GeocoderScope): Promise<readonly PlaceCandidate[]>;
}

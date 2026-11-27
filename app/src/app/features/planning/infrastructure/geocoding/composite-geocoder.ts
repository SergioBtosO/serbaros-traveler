import { Injectable } from '@angular/core';
import { Geocoder, type GeocoderScope, type PlaceCandidate } from '../../application/geocoder';
import { NominatimGeocoder } from './nominatim-geocoder';
import { searchPopularCities } from './popular-cities-geocoder';

/**
 * Adaptador de `Geocoder` (hexagonal-architecture §4): la lista rápida sin conexión mientras se escribe
 * y Nominatim al pulsar «Buscar». Un proxy propio lo sustituirá en V2.
 */
@Injectable()
export class CompositeGeocoder extends Geocoder {
  private readonly online = new NominatimGeocoder();

  async search(query: string, scope: GeocoderScope): Promise<readonly PlaceCandidate[]> {
    return scope === 'popular' ? searchPopularCities(query) : this.online.search(query);
  }
}

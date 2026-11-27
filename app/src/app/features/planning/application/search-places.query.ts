import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { domainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { cleanText } from '@/shared/kernel/domain/text';
import type { Geocoder, GeocoderScope, PlaceCandidate } from './geocoder';

/** Longitud máxima de la búsqueda: evita mandar textos enormes al servicio. */
export const PLACE_QUERY_MAX = 120;

/** Consulta SearchPlacesQuery (TV1-027): ciudades para añadir como parada. */
export class SearchPlacesQuery {
  constructor(private readonly geocoder: Geocoder) {}

  async execute(
    query: string,
    scope: GeocoderScope,
  ): Promise<Result<readonly PlaceCandidate[], DomainError>> {
    const text = cleanText(query).slice(0, PLACE_QUERY_MAX);
    if (!text) return ok([]);
    try {
      return ok(await this.geocoder.search(text, scope));
    } catch {
      return err(
        domainError('GEOCODER_UNAVAILABLE', 'No se pudo conectar con el buscador de lugares'),
      );
    }
  }
}

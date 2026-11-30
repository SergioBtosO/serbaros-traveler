import type { TripId } from '@/shared/kernel/domain/ids';

/**
 * Puerto ACL de trips hacia el payload legacy pendiente de un viaje (B1, ADR-005), que es de
 * data-portability. `DuplicateTrip` lo llama dentro de su transacción para que la copia conserve lo que
 * ninguna feature ha consumido aún (agenda sin consumir y, en bruto, pagos, fondo y subgrupos para
 * finance en S06), sin duplicar lo ya consumido, que la copia ya tiene en las tablas de cada feature.
 * `ids` es el mapa id original → id de la copia (viaje, paradas, integrantes, orígenes y grupos).
 * Adaptador: `DataPortabilityPayloadCopier` sobre la public-api de data-portability.
 */
export abstract class LegacyPayloadCopier {
  abstract copy(from: TripId, to: TripId, ids: ReadonlyMap<string, string>): Promise<void>;
}

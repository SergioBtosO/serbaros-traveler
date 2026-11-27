import type { StopId, TripId } from '@/shared/kernel/domain/ids';

/** Parada de la ruta de agenda, para elegir dónde se une o deja la ruta un integrante (C11). */
export interface RouteStopOption {
  readonly id: StopId;
  readonly name: string;
}

/**
 * Puerto de salida (TV1-029): las paradas de la **ruta de agenda** del viaje (C2), en orden. El
 * itinerario de cada persona se refiere a ellas por id (C11). Lo implementa un ACL sobre
 * `planning/public-api.ts`. Sin plan todavía, la lista está vacía.
 */
export abstract class RouteStopsReader {
  abstract agendaStops(tripId: TripId): Promise<readonly RouteStopOption[]>;
}

import type { TripId } from '@/shared/kernel/domain/ids';

/** Resumen de la agenda de un viaje (planning: ¿hay trabajo al cambiar la ruta de agenda?, D-43). */
export interface AgendaSummary {
  readonly tripId: TripId;
  readonly entries: number;
  readonly experiences: number;
}

/**
 * Consulta GetAgendaSummariesQuery: un resumen por viaje pedido. Contrato fijado en el arranque de S05;
 * hasta la fase 2 (TV1-033) lo implementa `NullGetAgendaSummariesQuery`.
 */
export abstract class GetAgendaSummariesQuery {
  abstract execute(tripIds: readonly TripId[]): Promise<readonly AgendaSummary[]>;
}

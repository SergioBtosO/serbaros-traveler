import type { TripId } from '@/shared/kernel/domain/ids';

/**
 * Resumen de Reservas de un viaje para otras features: notifications (reservas pendientes, RN-66),
 * planning (¿hay trabajo al cambiar la ruta de agenda?, D-43) y reporting (S06).
 */
export interface BookingSummary {
  readonly tripId: TripId;
  /** `BookingGate.approved` (puerta abierta para reservar). */
  readonly approved: boolean;
  readonly routeApproved: boolean;
  /** Partidas del viaje, de cualquier categoría. */
  readonly items: number;
  /** Partidas en `pending` (RN-66). */
  readonly pendingItems: number;
}

/**
 * Consulta GetBookingSummariesQuery: un resumen por viaje pedido, en el mismo orden. Contrato fijado en
 * el arranque de S05; hasta la fase 2 (TV1-031/032) lo implementa `NullGetBookingSummariesQuery`.
 */
export abstract class GetBookingSummariesQuery {
  abstract execute(tripIds: readonly TripId[]): Promise<readonly BookingSummary[]>;
}

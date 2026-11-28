import type { RouteId, TripId } from '@/shared/kernel/domain/ids';

/** Lo que bookings necesita saber del evento `AgendaRouteChanged` de planning. */
export interface AgendaRouteChange {
  readonly tripId: TripId;
  readonly routeId: RouteId;
}

/**
 * Manejador de `AgendaRouteChanged` (RN-24, RN-25, **D-43**): pone `routeApproved = false` y conserva
 * `approved`, el checklist y las partidas. Corre dentro de la transacción de SetAgendaRoute o
 * DeleteRoute (ADR-020): si lanza, planning tampoco guarda. Contrato fijado en el arranque de S05;
 * hasta que la fase 2 tenga `BookingGateRepository` lo implementa `NullInvalidateRouteApproval`.
 */
export abstract class InvalidateRouteApproval {
  abstract execute(change: AgendaRouteChange): Promise<void>;
}

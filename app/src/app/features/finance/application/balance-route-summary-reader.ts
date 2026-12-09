import type { TripId } from '@/shared/kernel/domain/ids';

export interface BalanceRouteSummary {
  readonly routeName: string;
  readonly stops: number;
  readonly nights: number;
}

/**
 * Resumen de la ruta de agenda que Balance muestra mientras está en «Borrador provisional» (D-70).
 * La aprobación en sí la leen `RouteApprovalReader` y `RouteApprovalCommands` del kernel.
 */
export abstract class BalanceRouteSummaryReader {
  abstract routeSummary(tripId: TripId): Promise<BalanceRouteSummary | null>;
}

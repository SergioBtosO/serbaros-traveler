import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { Instant } from '@/shared/kernel/domain/time';

/**
 * Contratos de finance para otras features (arranque de S06). Los implementan stubs neutros en
 * `infrastructure/null/` hasta la fase 2, que los sustituye sin cambiar firmas.
 */

/**
 * HasMemberFinanceReferencesQuery (**D-16**): ¿el integrante paga, cobra o aporta en algún pago o
 * aporte del viaje? Si es así, trips ofrece la baja en lugar del borrado. La baja puede seguir pagando
 * y cobrando para liquidar su saldo.
 */
export abstract class HasMemberFinanceReferencesQuery {
  abstract execute(tripId: TripId, memberId: MemberId): Promise<boolean>;
}

/**
 * CopyTripFinance: copia pagos, fondo y tasas propias de un viaje a su duplicado, con ids nuevos y
 * remapeando los ids de integrante según `memberIds` (`DuplicateTrip` renueva todos los ids, C7).
 * Va en la transacción de `DuplicateTrip` (TripDependents). El borrado no necesita contrato: lo
 * hace `TripScopedDataEraser` por `tripId`.
 */
export abstract class CopyTripFinance {
  abstract execute(
    from: TripId,
    to: TripId,
    memberIds: ReadonlyMap<MemberId, MemberId>,
    at: Instant,
  ): Promise<void>;
}

/** Resumen financiero de un viaje para reporting (dashboard e informes). */
export interface FinanceSummary {
  readonly tripId: TripId;
  /** Gasto real (D-03/D-14) convertido a EUR con la tabla del viaje (D-48). */
  readonly actualSpentEur: Money;
  /** Pendiente de liquidar entre integrantes, en EUR (`0` si está todo saldado). */
  readonly pendingToSettleEur: Money;
  readonly payments: number;
}

/** GetFinanceSummariesQuery: resúmenes de varios viajes (en el orden recibido). */
export abstract class GetFinanceSummariesQuery {
  abstract execute(tripIds: readonly TripId[]): Promise<readonly FinanceSummary[]>;
}

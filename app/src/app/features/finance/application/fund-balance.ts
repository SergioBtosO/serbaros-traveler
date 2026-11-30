import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { FundMemberPosition, FundStatement } from '../domain/fund-refund-calculator';

/**
 * Contrato del fondo común con saldos (TV1-036 → TV1-035, **D-04 y D-15**). `SettlementCalculator`
 * (finance-saldos) suma el **aporte imputado** de cada integrante a lo que pagó:
 *
 *   saldo = pagado + aporte imputado − cuota + enviados − recibidos
 *
 * Todos los importes van en EUR, la moneda de cálculo (ADR-018). Cada aporte guarda su tasa aplicada
 * (D-48), así que el fondo ya los tiene en EUR. El gasto del fondo lo convierte saldos con la tasa de
 * cada partida y lo pasa aquí: así hay una sola conversión por importe (D-13, R2).
 *
 * Firma propuesta al coordinador el primer día de la fase 2 (30-nov-2026). No se cambia sin avisar.
 *
 * - `FundMemberPosition`: `memberId`, `contributed` (pagados + pendientes, D-51), `pending`,
 *   `refundShare` (> 0 sobrante que se le devuelve, < 0 déficit que cubre; R4) e `imputed`
 *   (`contributed − refundShare`: lo que saldos suma al pagado).
 * - `FundBalance`: totales del fondo, `balance = contributed − spent`, `unallocatedDeficit` (déficit
 *   sin aportantes, la UI avisa) y `members` (solo aportantes, en orden de alta).
 */
export type { FundMemberPosition };

/** Estado del fondo de un viaje, en EUR. Sin fondo, todo a 0 y `members` vacío. */
export interface FundBalance extends FundStatement {
  readonly tripId: TripId;
}

/**
 * FundBalanceQuery: el estado del fondo para un gasto dado.
 * - `spentEur`: gasto **real** pagado por el fondo (`payer.kind === 'fund'` y `kind === 'actual'`,
 *   D-03 y D-14), ya convertido a EUR.
 * - `memberOrder`: ids de los integrantes en orden de alta, de baja incluidos (D-16). Desempata R4.
 */
export abstract class FundBalanceQuery {
  abstract execute(
    tripId: TripId,
    spentEur: Money,
    memberOrder: readonly MemberId[],
  ): Promise<FundBalance>;
}

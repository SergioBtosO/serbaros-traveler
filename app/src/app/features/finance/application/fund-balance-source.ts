import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { ImputedContribution } from '../domain/settlement-calculator';

export type { ImputedContribution };

/**
 * Lo que el fondo común aporta a los saldos (D-04, D-15). Importes en EUR.
 * Invariante: Σ `imputed` = `spentEur` + `unallocatedDeficitEur` (reparto por mayor resto, D-13 R4;
 * desempate por orden de alta).
 */
export interface FundBalanceSnapshot {
  readonly contributedEur: Money;
  readonly spentEur: Money;
  /** Aportado − gastado. Negativo = déficit (D-15: la UI avisa). */
  readonly availableEur: Money;
  /** Déficit sin aportantes a quien imputarlo (cuando nadie aportó y el fondo gastó). */
  readonly unallocatedDeficitEur: Money;
  readonly closed: boolean;
  readonly deficit: boolean;
  readonly imputed: readonly ImputedContribution[];
}

/**
 * Puerto de salida que necesitan los saldos (contrato con finance-fondo, TV1-036). Lo define saldos,
 * que es quien lo consume; el fondo lo implementa en `application/fund-balance.ts` y lo compone en
 * `finance-fund.providers.ts`. Hasta entonces responde el nulo (`NullFundBalanceSource`: sin aportes).
 */
export abstract class FundBalanceSource {
  /**
   * @param fundSpentEur gasto real (D-14) pagado por el fondo, ya convertido con la tasa de cada
   *   partida (D-48). Lo calcula saldos con `SettlementCalculator`.
   * @param memberOrder integrantes del viaje en orden de alta, de baja incluidos (D-16). Desempata R4.
   */
  abstract forTrip(
    tripId: TripId,
    fundSpentEur: Money,
    memberOrder: readonly MemberId[],
  ): Promise<FundBalanceSnapshot>;
}

/** Aportes imputados de un integrante (para mostrarlo en su tarjeta). */
export const imputedOf = (snapshot: FundBalanceSnapshot, memberId: MemberId): Money | null =>
  snapshot.imputed.find((i) => i.memberId === memberId)?.amount ?? null;

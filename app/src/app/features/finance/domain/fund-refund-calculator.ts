import type { MemberId } from '@/shared/kernel/domain/ids';
import { zeroMoney, type Money } from '@/shared/kernel/domain/money';
import type { Contribution } from './contribution';

/**
 * Umbral para mostrar la devolución al cerrar (RN-62, paridad: `disponible > 0,5`). Es el mismo valor
 * que `SettlementTolerance` (D-13, R6), pero aquí solo decide si se pinta la caja de devolución.
 */
export const REFUND_VISIBLE_THRESHOLD_MINOR = 50;

/** Posición de un aportante en el fondo, en EUR (la moneda de cálculo, ADR-018). */
export interface FundMemberPosition {
  readonly memberId: MemberId;
  /** Pagados más pendientes (D-51). */
  readonly contributed: Money;
  /** De lo aportado, lo pendiente (D-51). */
  readonly pending: Money;
  /** > 0: parte del sobrante que se le devuelve. < 0: parte del déficit que cubre (D-15, R4). */
  readonly refundShare: Money;
  /** Aporte imputado = `contributed − refundShare` (D-04, D-15). */
  readonly imputed: Money;
}

/** Estado del fondo en EUR. */
export interface FundStatement {
  readonly closed: boolean;
  readonly contributed: Money;
  readonly pending: Money;
  readonly spent: Money;
  /** `contributed − spent`: > 0 sobrante, < 0 déficit. */
  readonly balance: Money;
  /** Déficit sin aportantes a quien repartirlo. */
  readonly unallocatedDeficit: Money;
  /** Aportantes en orden de alta; al final, los que ya no están en `memberOrder`. */
  readonly members: readonly FundMemberPosition[];
}

/**
 * Método del mayor resto sobre céntimos (D-13, R4): reparte `total` en proporción a `weights` sin
 * perder ni inventar céntimos. Los céntimos sobrantes van a los mayores restos; a igual resto, al de
 * menor índice (orden de alta). Un total negativo (déficit) se reparte en valor absoluto y se devuelve
 * en negativo. Aritmética en `bigint`: `total × peso` puede pasar de 2^53.
 */
export function allocateByLargestRemainder(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((s, w) => s + BigInt(w), 0n);
  if (sum <= 0n || total === 0) return weights.map(() => 0);
  const sign = total < 0 ? -1 : 1;
  const amount = BigInt(Math.abs(total));
  const parts = weights.map((w, index) => {
    const product = amount * BigInt(w);
    return { index, floor: product / sum, remainder: product % sum };
  });
  let left = amount - parts.reduce((s, p) => s + p.floor, 0n);
  const byRemainder = [...parts].sort((a, b) =>
    a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
  );
  const extra = new Set<number>();
  for (const part of byRemainder) {
    if (left <= 0n) break;
    extra.add(part.index);
    left -= 1n;
  }
  return parts.map((p) => sign * (Number(p.floor) + (extra.has(p.index) ? 1 : 0)) + 0);
}

export interface FundStatementInput {
  readonly closed: boolean;
  readonly contributions: readonly Contribution[];
  /** Gasto real pagado por el fondo, ya en EUR (D-03, D-14). */
  readonly spent: Money;
  /** Integrantes en orden de alta, de baja incluidos (D-16). */
  readonly memberOrder: readonly MemberId[];
}

/**
 * **FundRefundCalculator** (servicio de dominio puro, domain-model §4.5). Calcula, con el fondo
 * abierto o cerrado (**D-15**, saldo en vivo), cuánto ha aportado cada persona, qué parte del sobrante
 * se le devuelve o qué parte del déficit cubre, y su aporte imputado. La suma de aportes imputados es
 * el gasto del fondo: el sobrante no entra en la liquidación entre personas (lo devuelve el fondo) y
 * no se cuenta dos veces (D-04).
 */
export function computeFundStatement(input: FundStatementInput): FundStatement {
  const totals = new Map<MemberId, { contributed: number; pending: number }>();
  for (const c of input.contributions) {
    const t = totals.get(c.memberId) ?? { contributed: 0, pending: 0 };
    t.contributed += c.amountEur.amountMinor;
    if (c.status === 'pending') t.pending += c.amountEur.amountMinor;
    totals.set(c.memberId, t);
  }
  const rank = new Map(input.memberOrder.map((id, i) => [id, i]));
  const contributors = [...totals.keys()]
    .map((id, firstSeen) => ({ id, order: rank.get(id) ?? input.memberOrder.length + firstSeen }))
    .sort((a, b) => a.order - b.order)
    .map((c) => c.id);

  const contributed = [...totals.values()].reduce((s, t) => s + t.contributed, 0);
  const pending = [...totals.values()].reduce((s, t) => s + t.pending, 0);
  const balance = contributed - input.spent.amountMinor;
  const weights = contributors.map((id) => totals.get(id)!.contributed);
  const shares = allocateByLargestRemainder(balance, weights);
  const eur = (amountMinor: number): Money => ({ amountMinor: amountMinor + 0, currency: 'EUR' });

  return {
    closed: input.closed,
    contributed: eur(contributed),
    pending: eur(pending),
    spent: eur(input.spent.amountMinor),
    balance: eur(balance),
    unallocatedDeficit: balance < 0 && contributors.length === 0 ? eur(-balance) : zeroMoney('EUR'),
    members: contributors.map((memberId, i) => {
      const t = totals.get(memberId)!;
      const share = shares[i]!;
      return {
        memberId,
        contributed: eur(t.contributed),
        pending: eur(t.pending),
        refundShare: eur(share),
        imputed: eur(t.contributed - share),
      };
    }),
  };
}

/** RN-62: la caja «Devolución proporcional del sobrante» solo se pinta con el fondo cerrado y > 0,50. */
export const isRefundVisible = (statement: FundStatement): boolean =>
  statement.closed &&
  statement.balance.amountMinor > REFUND_VISIBLE_THRESHOLD_MINOR &&
  statement.contributed.amountMinor > 0;

/** D-15: la UI avisa si el fondo ha gastado más de lo aportado. */
export const hasDeficit = (statement: FundStatement): boolean => statement.balance.amountMinor < 0;

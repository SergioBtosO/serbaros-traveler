import type { BookingItemId, MemberId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { CALCULATION_CURRENCY } from './exchange';
import type { Expense, ExpensePayer } from './expense';

/**
 * **SettlementCalculator** (servicio de dominio puro, domain-model §4.5). Calcula en céntimos de EUR:
 * - cuota a partes iguales entre los participantes; el céntimo sobrante va uno a uno por orden de alta
 *   (D-13, R3), así cada gasto reparte exactamente su importe;
 * - solo el gasto real (D-03, D-14); el previsto y el de 0 € no reparten nada;
 * - el gasto pagado por el fondo se reparte entre sus participantes y el aporte imputado entra en el
 *   saldo de cada aportante (D-04, D-15). El aporte imputado lo da el fondo (`FundBalanceSource`);
 * - saldo = pagado + aporte imputado − cuota + enviados − recibidos (RN-57);
 * - liquidación «simplificada» (voraz) y «uno a uno» (neto bilateral menos los pagos del par), con la
 *   tolerancia de 0,50 € (RN-58/59, `SETTLEMENT_TOLERANCE_MINOR`).
 *
 * Los integrantes de baja (D-16) cuentan como cualquier otro: conservan su saldo hasta que se liquide.
 */

/** Tolerancia de liquidación (RN-58, D-13 R6): 0,50 €, en céntimos. */
export const SETTLEMENT_TOLERANCE_MINOR = 50;

/** Gasto ya convertido a EUR (D-48). Solo lo necesario para repartir. */
export type SettlementExpense = Pick<Expense, 'payer' | 'participants' | 'kind'> & {
  readonly itemId: BookingItemId;
  readonly amount: Money;
};

/** Pago entre integrantes ya convertido a EUR. */
export interface PaymentFlow {
  readonly from: MemberId;
  readonly to: MemberId;
  readonly amount: Money;
}

/** Aporte imputado al fondo (D-15): aporte − su parte del sobrante (o + su parte del déficit), en EUR. */
export interface ImputedContribution {
  readonly memberId: MemberId;
  readonly amount: Money;
}

export interface SettlementInput {
  /** Integrantes en orden de alta, también los de baja (D-16). */
  readonly members: readonly MemberId[];
  readonly expenses: readonly SettlementExpense[];
  readonly payments: readonly PaymentFlow[];
  readonly imputedContributions: readonly ImputedContribution[];
}

export interface MemberBalance {
  readonly memberId: MemberId;
  readonly paid: Money;
  readonly imputedContribution: Money;
  readonly share: Money;
  readonly sent: Money;
  readonly received: Money;
  /** > 0: le deben; < 0: debe. */
  readonly net: Money;
}

/** Transferencia pendiente para liquidar, con lo que ya se pagó en ese sentido (RN-59). */
export interface Transfer {
  readonly from: MemberId;
  readonly to: MemberId;
  readonly amount: Money;
  readonly alreadyPaid: Money;
}

export interface Settlement {
  readonly balances: readonly MemberBalance[];
  readonly simplified: readonly Transfer[];
  readonly pairwise: readonly Transfer[];
  /** Suma de la liquidación simplificada: lo que falta por liquidar. */
  readonly pending: Money;
  /** «¡Cuentas saldadas!»: no queda ninguna transferencia por encima de la tolerancia. */
  readonly settled: boolean;
  /** Gasto real pagado por el fondo (D-04). */
  readonly fundSpent: Money;
}

const eur = (amountMinor: number): Money => ({
  amountMinor: amountMinor + 0,
  currency: CALCULATION_CURRENCY,
});

function assertEur(value: Money): number {
  if (value.currency !== CALCULATION_CURRENCY) {
    throw new Error(`SettlementCalculator calcula en EUR, no en ${value.currency}`);
  }
  return value.amountMinor;
}

/**
 * Reparte `amountMinor` entre `participants` (ya en orden de alta): a partes iguales y el céntimo
 * sobrante uno a uno desde el primero (D-13, R3).
 */
export function splitEvenly(
  amountMinor: number,
  participants: readonly MemberId[],
): ReadonlyMap<MemberId, number> {
  const n = participants.length;
  const shares = new Map<MemberId, number>();
  if (n === 0) return shares;
  const base = Math.floor(amountMinor / n);
  const remainder = amountMinor - base * n;
  participants.forEach((id, index) => shares.set(id, base + (index < remainder ? 1 : 0)));
  return shares;
}

interface Totals {
  paid: number;
  imputed: number;
  share: number;
  sent: number;
  received: number;
}

const pairKey = (from: MemberId, to: MemberId) => `${from}|${to}`;

/** Estado de un saldo para la píldora (D-13): por debajo de 0,50 € se muestra «Saldado». */
export function balanceStanding(net: Money): 'owed' | 'owes' | 'settled' {
  if (net.amountMinor >= SETTLEMENT_TOLERANCE_MINOR) return 'owed';
  if (net.amountMinor <= -SETTLEMENT_TOLERANCE_MINOR) return 'owes';
  return 'settled';
}

function payerOf(payer: ExpensePayer): MemberId | 'fund' | null {
  if (payer.kind === 'fund') return 'fund';
  return payer.kind === 'member' ? payer.memberId : null;
}

export function calculateSettlement(input: SettlementInput): Settlement {
  const order = new Map(input.members.map((id, index) => [id, index]));
  const totals = new Map<MemberId, Totals>(
    input.members.map((id) => [id, { paid: 0, imputed: 0, share: 0, sent: 0, received: 0 }]),
  );
  /** debts[deudor|acreedor] = céntimos de cuotas que el deudor debe al pagador. */
  const debts = new Map<string, number>();
  const paidByPair = new Map<string, number>();
  let fundSpent = 0;

  for (const expense of input.expenses) {
    const amount = assertEur(expense.amount);
    if (expense.kind !== 'actual' || amount <= 0) continue;
    const payer = payerOf(expense.payer);
    if (payer === null || (payer !== 'fund' && !totals.has(payer))) continue;
    const participants = [...new Set(expense.participants)]
      .filter((id) => totals.has(id))
      .sort((a, b) => order.get(a)! - order.get(b)!);
    if (participants.length === 0) continue;
    if (payer === 'fund') fundSpent += amount;
    else totals.get(payer)!.paid += amount;
    for (const [id, share] of splitEvenly(amount, participants)) {
      totals.get(id)!.share += share;
      if (payer !== 'fund' && id !== payer) {
        const key = pairKey(id, payer);
        debts.set(key, (debts.get(key) ?? 0) + share);
      }
    }
  }

  for (const contribution of input.imputedContributions) {
    const amount = assertEur(contribution.amount);
    const member = totals.get(contribution.memberId);
    if (member) member.imputed += amount;
  }

  for (const payment of input.payments) {
    const amount = assertEur(payment.amount);
    if (amount <= 0) continue;
    const from = totals.get(payment.from);
    const to = totals.get(payment.to);
    if (from) from.sent += amount;
    if (to) to.received += amount;
    const key = pairKey(payment.from, payment.to);
    paidByPair.set(key, (paidByPair.get(key) ?? 0) + amount);
  }

  const balances: MemberBalance[] = input.members.map((memberId) => {
    const t = totals.get(memberId)!;
    return {
      memberId,
      paid: eur(t.paid),
      imputedContribution: eur(t.imputed),
      share: eur(t.share),
      sent: eur(t.sent),
      received: eur(t.received),
      net: eur(t.paid + t.imputed - t.share + t.sent - t.received),
    };
  });

  const alreadyPaid = (from: MemberId, to: MemberId) => eur(paidByPair.get(pairKey(from, to)) ?? 0);
  const simplified = simplify(balances, alreadyPaid);
  const pairwise = pairwiseTransfers(input.members, debts, paidByPair, alreadyPaid);
  const pending = simplified.reduce((sum, t) => sum + t.amount.amountMinor, 0);
  return {
    balances,
    simplified,
    pairwise,
    pending: eur(pending),
    settled: simplified.length === 0,
    fundSpent: eur(fundSpent),
  };
}

/**
 * Liquidación simplificada (legacy l. 10344-10364): deudores y acreedores por encima de la tolerancia,
 * de mayor a menor importe (empates por orden de alta), emparejados de forma voraz.
 */
function simplify(
  balances: readonly MemberBalance[],
  alreadyPaid: (from: MemberId, to: MemberId) => Money,
): Transfer[] {
  const tol = SETTLEMENT_TOLERANCE_MINOR;
  const byAmount = (a: { amt: number }, b: { amt: number }) => b.amt - a.amt;
  const debtors = balances
    .filter((b) => b.net.amountMinor < -tol)
    .map((b) => ({ id: b.memberId, amt: -b.net.amountMinor }))
    .sort(byAmount);
  const creditors = balances
    .filter((b) => b.net.amountMinor > tol)
    .map((b) => ({ id: b.memberId, amt: b.net.amountMinor }))
    .sort(byAmount);
  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].amt, creditors[j].amt);
    if (amount >= tol) {
      transfers.push({
        from: debtors[i].id,
        to: creditors[j].id,
        amount: eur(amount),
        alreadyPaid: alreadyPaid(debtors[i].id, creditors[j].id),
      });
    }
    debtors[i].amt -= amount;
    creditors[j].amt -= amount;
    if (debtors[i].amt < tol) i++;
    if (creditors[j].amt < tol) j++;
  }
  return transfers;
}

/**
 * Uno a uno (legacy l. 10367-10394): por cada par en orden de alta, lo que cada uno debe al otro por
 * cuotas menos lo que ya le pagó; se muestra el neto si llega a la tolerancia.
 */
function pairwiseTransfers(
  members: readonly MemberId[],
  debts: ReadonlyMap<string, number>,
  paidByPair: ReadonlyMap<string, number>,
  alreadyPaid: (from: MemberId, to: MemberId) => Money,
): Transfer[] {
  const owes = (from: MemberId, to: MemberId) =>
    (debts.get(pairKey(from, to)) ?? 0) - (paidByPair.get(pairKey(from, to)) ?? 0);
  const transfers: Transfer[] = [];
  for (let a = 0; a < members.length; a++) {
    for (let b = a + 1; b < members.length; b++) {
      const [idA, idB] = [members[a], members[b]];
      const net = owes(idA, idB) - owes(idB, idA);
      if (net >= SETTLEMENT_TOLERANCE_MINOR) {
        transfers.push({
          from: idA,
          to: idB,
          amount: eur(net),
          alreadyPaid: alreadyPaid(idA, idB),
        });
      } else if (net <= -SETTLEMENT_TOLERANCE_MINOR) {
        transfers.push({
          from: idB,
          to: idA,
          amount: eur(-net),
          alreadyPaid: alreadyPaid(idB, idA),
        });
      }
    }
  }
  return transfers;
}

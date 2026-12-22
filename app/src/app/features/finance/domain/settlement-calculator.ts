import type { BookingItemId, MemberId } from '@/shared/kernel/domain/ids';
import { allocateSplitMinor } from '@/shared/kernel/domain/expense-split';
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

export type SettlementExpense = Pick<
  Expense,
  'payer' | 'participants' | 'split' | 'direction' | 'kind'
> & {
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
  fundShare: number;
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
    input.members.map((id) => [
      id,
      { paid: 0, imputed: 0, share: 0, fundShare: 0, sent: 0, received: 0 },
    ]),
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
    const sign = expense.direction === 'income' ? -1 : 1;
    if (payer === 'fund') fundSpent += sign * amount;
    else totals.get(payer)!.paid += sign * amount;
    for (const [id, share] of allocateSplitMinor(amount, participants, expense.split)) {
      totals.get(id)!.share += sign * share;
      if (payer === 'fund') {
        totals.get(id)!.fundShare += sign * share;
      } else if (id !== payer) {
        const key = sign > 0 ? pairKey(id, payer) : pairKey(payer, id);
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
  const pairwise = pairwiseTransfers(
    input.members,
    balances,
    totals,
    debts,
    paidByPair,
    alreadyPaid,
    simplified.length === 0,
  );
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
 * Uno a uno (RN-58/59): parte de las deudas bilaterales (incluyendo la compensación del fondo común
 * `imputed - fundShare`) menos los pagos directos, cancela ciclos, redirige sobrepagos (p. ej. pagos
 * hechos en modo simplificado) y colapsa nodos ya saldados para que los flujos cuadren con `net` y
 * queden vacíos cuando `settled === true`.
 */
function pairwiseTransfers(
  members: readonly MemberId[],
  balances: readonly MemberBalance[],
  totals: ReadonlyMap<MemberId, Totals>,
  debts: ReadonlyMap<string, number>,
  paidByPair: ReadonlyMap<string, number>,
  alreadyPaid: (from: MemberId, to: MemberId) => Money,
  settled: boolean,
): Transfer[] {
  if (settled) return [];

  const expenseDebts = new Map(debts);
  const byAmountDesc = (a: { amt: number }, b: { amt: number }) => b.amt - a.amt;
  const fundDebtors: { id: MemberId; amt: number }[] = [];
  const fundCreditors: { id: MemberId; amt: number }[] = [];
  for (const id of members) {
    const t = totals.get(id)!;
    const fundNet = t.imputed - t.fundShare;
    if (fundNet < 0) fundDebtors.push({ id, amt: -fundNet });
    else if (fundNet > 0) fundCreditors.push({ id, amt: fundNet });
  }
  fundDebtors.sort(byAmountDesc);
  fundCreditors.sort(byAmountDesc);
  let fi = 0;
  let fj = 0;
  while (fi < fundDebtors.length && fj < fundCreditors.length) {
    const amount = Math.min(fundDebtors[fi].amt, fundCreditors[fj].amt);
    if (amount > 0) {
      const key = pairKey(fundDebtors[fi].id, fundCreditors[fj].id);
      expenseDebts.set(key, (expenseDebts.get(key) ?? 0) + amount);
    }
    fundDebtors[fi].amt -= amount;
    fundCreditors[fj].amt -= amount;
    if (fundDebtors[fi].amt === 0) fi++;
    if (fundCreditors[fj].amt === 0) fj++;
  }

  const expenseNet = (u: MemberId, v: MemberId): number =>
    Math.max(0, (expenseDebts.get(pairKey(u, v)) ?? 0) - (expenseDebts.get(pairKey(v, u)) ?? 0));

  const edges = new Map<MemberId, Map<MemberId, number>>(members.map((id) => [id, new Map()]));
  const getEdge = (u: MemberId, v: MemberId): number => edges.get(u)?.get(v) ?? 0;
  const setEdge = (u: MemberId, v: MemberId, weight: number): void => {
    const row = edges.get(u)!;
    if (weight <= 0) row.delete(v);
    else row.set(v, weight);
  };
  const addFlow = (u: MemberId, v: MemberId, delta: number): void => {
    if (delta <= 0 || u === v) return;
    const reverse = getEdge(v, u);
    if (reverse >= delta) {
      setEdge(v, u, reverse - delta);
    } else if (reverse > 0) {
      setEdge(v, u, 0);
      setEdge(u, v, getEdge(u, v) + (delta - reverse));
    } else {
      setEdge(u, v, getEdge(u, v) + delta);
    }
  };

  for (let a = 0; a < members.length; a++) {
    for (let b = a + 1; b < members.length; b++) {
      const [idA, idB] = [members[a], members[b]];
      const raw =
        (expenseDebts.get(pairKey(idA, idB)) ?? 0) -
        (paidByPair.get(pairKey(idA, idB)) ?? 0) -
        ((expenseDebts.get(pairKey(idB, idA)) ?? 0) - (paidByPair.get(pairKey(idB, idA)) ?? 0));
      if (raw > 0) setEdge(idA, idB, raw);
      else if (raw < 0) setEdge(idB, idA, -raw);
    }
  }

  const cancelCycles = (): void => {
    const findAndCancel = (): boolean => {
      const state = new Map<MemberId, 0 | 1 | 2>();
      const stack: MemberId[] = [];
      const dfs = (u: MemberId): boolean => {
        state.set(u, 1);
        stack.push(u);
        for (const v of members) {
          if (getEdge(u, v) <= 0) continue;
          const st = state.get(v) ?? 0;
          if (st === 1) {
            const cycle = [...stack.slice(stack.indexOf(v)), v];
            let minFlow = Infinity;
            for (let k = 0; k < cycle.length - 1; k++) {
              minFlow = Math.min(minFlow, getEdge(cycle[k], cycle[k + 1]));
            }
            for (let k = 0; k < cycle.length - 1; k++) {
              setEdge(cycle[k], cycle[k + 1], getEdge(cycle[k], cycle[k + 1]) - minFlow);
            }
            return true;
          }
          if (st === 0 && dfs(v)) return true;
        }
        stack.pop();
        state.set(u, 2);
        return false;
      };
      for (const m of members) {
        if ((state.get(m) ?? 0) === 0 && dfs(m)) return true;
      }
      return false;
    };
    while (findAndCancel()) {
      // Sigue cancelando hasta dejar un grafo acíclico dirigido.
    }
  };

  cancelCycles();

  const netByMember = new Map(balances.map((b) => [b.memberId, b.net.amountMinor]));
  const redirect = (u: MemberId, v: MemberId, w: MemberId, delta: number): void => {
    setEdge(u, v, getEdge(u, v) - delta);
    setEdge(v, w, getEdge(v, w) - delta);
    addFlow(u, w, delta);
    cancelCycles();
  };

  let changed = true;
  while (changed) {
    changed = false;
    // 1) Colapsa sobrepagos (p. ej. pagos hechos en modo simplificado que invierten una relación).
    for (const u of members) {
      for (const v of members) {
        const uv = getEdge(u, v);
        const cap = expenseNet(u, v);
        if (uv <= cap) continue;
        const w = members.find((cand) => cand !== u && getEdge(v, cand) > 0);
        if (!w) continue;
        redirect(u, v, w, Math.min(uv - cap, getEdge(v, w)));
        changed = true;
        break;
      }
      if (changed) break;
    }
    if (changed) continue;
    // 2) Colapsa nodos de paso ya saldados (< 0,50 €) que conservan entrada y salida.
    for (const v of members) {
      if (Math.abs(netByMember.get(v) ?? 0) >= SETTLEMENT_TOLERANCE_MINOR) continue;
      const u = members.find((cand) => getEdge(cand, v) > 0);
      if (!u) continue;
      const w = members.find((cand) => cand !== u && getEdge(v, cand) > 0);
      if (!w) continue;
      redirect(u, v, w, Math.min(getEdge(u, v), getEdge(v, w)));
      changed = true;
      break;
    }
  }

  const transfers: Transfer[] = [];
  for (let a = 0; a < members.length; a++) {
    for (let b = a + 1; b < members.length; b++) {
      const [idA, idB] = [members[a], members[b]];
      const ab = getEdge(idA, idB);
      const ba = getEdge(idB, idA);
      if (ab >= SETTLEMENT_TOLERANCE_MINOR) {
        transfers.push({ from: idA, to: idB, amount: eur(ab), alreadyPaid: alreadyPaid(idA, idB) });
      } else if (ba >= SETTLEMENT_TOLERANCE_MINOR) {
        transfers.push({ from: idB, to: idA, amount: eur(ba), alreadyPaid: alreadyPaid(idB, idA) });
      }
    }
  }
  return transfers;
}

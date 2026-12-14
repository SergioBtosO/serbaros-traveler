import cases from '../../../../../../docs/testing/casos-financieros-S00.json';
import type { BookingItemId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal, type Money } from '@/shared/kernel/domain/money';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { newCommonFund, settleDeficit, type CommonFund } from './common-fund';
import { createContribution, type ContributionId } from './contribution';
import { computeFundStatement } from './fund-refund-calculator';
import { calculateSettlement, type SettlementExpense } from './settlement-calculator';

/**
 * FON-01..04 de extremo a extremo: el fondo calcula el aporte imputado (`computeFundStatement`, lo que
 * sale por `FundBalanceSource`) y saldos liquida con el `SettlementCalculator` real. Los resultados
 * esperados son los del caso (`v1Expected`), sin cambios.
 */
interface FonCase {
  id: string;
  input: {
    travelers: { id: string }[];
    fund: { closed: boolean; contributions: { memberId: string; amount: number }[] };
    items: {
      id: string;
      status: string;
      cost: number;
      payerId: string;
      participantIds: string[];
    }[];
  };
  v1Expected: {
    shares: Record<string, string>;
    net: Record<string, string>;
    simplifiedTransfers: { from: string; to: string; amount: string }[];
  };
}

const all = (cases as unknown as { cases: FonCase[] }).cases;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const eur = (value: number): Money => {
  const m = moneyFromDecimal(value, 'EUR');
  if (!m.ok) throw new Error('money');
  return m.value;
};
const dec = (m: Money) => (m.amountMinor / 100).toFixed(2);
const at = '2026-11-30T10:00:00.000Z' as Instant;
const date = '2026-11-30' as LocalDate;

function scenario(c: FonCase, closed: boolean) {
  const ids = new Map(c.input.travelers.map((t, i) => [t.id, uuid(100 + i) as MemberId]));
  const back = new Map([...ids].map(([k, v]) => [v, k]));
  const order = [...ids.values()];
  let fund: CommonFund = { ...newCommonFund(uuid(1) as TripId, at), closed };
  fund = {
    ...fund,
    contributions: c.input.fund.contributions.map((raw, i) => {
      const made = createContribution({
        id: uuid(900 + i) as ContributionId,
        memberId: ids.get(raw.memberId)!,
        amount: eur(raw.amount),
        date,
        method: 'Transferencia',
        notes: '',
      });
      if (!made.ok) throw new Error(made.error.code);
      return made.value;
    }),
  };
  const expenses: SettlementExpense[] = c.input.items.map((item, i) => ({
    itemId: uuid(600 + i) as BookingItemId,
    amount: eur(item.cost),
    payer:
      item.payerId === '__fund__'
        ? { kind: 'fund' }
        : { kind: 'member', memberId: ids.get(item.payerId)! },
    participants: item.participantIds.map((p) => ids.get(p)!),
    kind: item.status === 'paid' || item.status === 'reserved' ? 'actual' : 'planned',
  }));
  const spent = eur(
    c.input.items.filter((i) => i.payerId === '__fund__').reduce((s, i) => s + i.cost, 0),
  );
  const settle = (f: CommonFund) => {
    const statement = computeFundStatement({ ...f, spent, memberOrder: order });
    return {
      statement,
      settlement: calculateSettlement({
        members: order,
        expenses,
        payments: [],
        imputedContributions: statement.members.map((p) => ({
          memberId: p.memberId,
          amount: p.imputed,
        })),
      }),
    };
  };
  return { fund, back, order, spent, settle };
}

function summary(back: Map<MemberId, string>, settlement: ReturnType<typeof calculateSettlement>) {
  return {
    shares: Object.fromEntries(
      settlement.balances.map((b) => [back.get(b.memberId)!, dec(b.share)]),
    ),
    net: Object.fromEntries(settlement.balances.map((b) => [back.get(b.memberId)!, dec(b.net)])),
    simplifiedTransfers: settlement.simplified.map((t) => ({
      from: back.get(t.from)!,
      to: back.get(t.to)!,
      amount: `${dec(t.amount)} EUR`,
    })),
  };
}

describe('FON-01..04 de extremo a extremo: FundRefundCalculator + SettlementCalculator', () => {
  for (const id of ['FON-01', 'FON-02', 'FON-03', 'FON-04']) {
    const c = all.find((x) => x.id === id)!;
    for (const closed of [true, false]) {
      it(`${id} con el fondo ${closed ? 'cerrado' : 'abierto'} (D-15: mismos saldos)`, () => {
        const { fund, back, settle } = scenario(c, closed);
        const { settlement } = settle(fund);
        const { shares, net, simplifiedTransfers } = c.v1Expected;
        expect(summary(back, settlement)).toEqual({ shares, net, simplifiedTransfers });
        expect(settlement.balances.reduce((s, b) => s + b.net.amountMinor, 0)).toBe(0);
      });
    }
  }

  /**
   * Regla de los aportes `pending` (D-51): cuentan en lo aportado y, por tanto, en `imputed`, igual que
   * los pagados. Ejemplo FON-04 (A 60, B 40, gasto del fondo 130 entre A, B y C):
   * - sin registrar el reintegro: saldo del fondo −30, refundShare A −18 y B −12 → imputed A 78, B 52;
   * - con el reintegro pendiente (A 18 y B 12 `pending`): aportado 130, saldo 0 → imputed A 78, B 52;
   * - netos en ambos casos: A +34,66, B +8,67, C −43,33 (los del caso).
   * Registrar el reintegro no mueve ningún saldo: D-51 deja constancia de lo que D-15 ya imputaba.
   */
  it('D-51: el reintegro pendiente de FON-04 no cambia ningún saldo', () => {
    const c = all.find((x) => x.id === 'FON-04')!;
    const { fund, back, order, spent, settle } = scenario(c, false);
    const before = settle(fund);
    let n = 0;
    const settled = settleDeficit(fund, {
      statement: computeFundStatement({ ...fund, spent, memberOrder: order }),
      mode: { kind: 'pending-shares' },
      newId: () => uuid(700 + ++n) as ContributionId,
      date,
    });
    if (!settled.ok) throw new Error(settled.error.code);
    const after = settle(settled.value);
    expect(after.statement.balance.amountMinor).toBe(0);
    expect(after.statement.pending).toEqual(eur(30));
    expect(after.statement.members.map((p) => dec(p.imputed))).toEqual(['78.00', '52.00']);
    expect(summary(back, after.settlement)).toEqual(summary(back, before.settlement));
    expect(summary(back, after.settlement).net).toEqual(c.v1Expected.net);
  });

  /**
   * D-53: si C adelantó los 30 fuera de la app, es un aporte pagado suyo. Ya no hay déficit que repartir:
   * imputed A 60, B 40, C 30. Netos: A 60 − 43,34 = +16,66; B 40 − 43,33 = −3,33; C 30 − 43,33 = −13,33.
   */
  it('D-53: el déficit adelantado por C cuenta como pago suyo', () => {
    const c = all.find((x) => x.id === 'FON-04')!;
    const { fund, back, order, spent, settle } = scenario(c, false);
    const C = order[2]!;
    const settled = settleDeficit(fund, {
      statement: computeFundStatement({ ...fund, spent, memberOrder: order }),
      mode: { kind: 'advanced-by', memberId: C },
      newId: () => uuid(799) as ContributionId,
      date,
    });
    if (!settled.ok) throw new Error(settled.error.code);
    const { settlement } = settle(settled.value);
    expect(summary(back, settlement).net).toEqual({ A: '16.66', B: '-3.33', C: '-13.33' });
  });

  it('uno a uno cuadra al céntimo con balances.net en FON-01, FON-02 y FON-04 y queda vacío al saldar', () => {
    for (const id of ['FON-01', 'FON-02', 'FON-04']) {
      const c = all.find((x) => x.id === id)!;
      const { fund, order, spent, settle } = scenario(c, false);
      const { settlement } = settle(fund);
      for (const b of settlement.balances) {
        const flow =
          settlement.pairwise
            .filter((t) => t.to === b.memberId)
            .reduce((s, t) => s + t.amount.amountMinor, 0) -
          settlement.pairwise
            .filter((t) => t.from === b.memberId)
            .reduce((s, t) => s + t.amount.amountMinor, 0);
        expect(flow).toBe(b.net.amountMinor);
      }

      const settled = calculateSettlement({
        members: order,
        expenses: c.input.items.map((item, i) => ({
          itemId: uuid(600 + i) as BookingItemId,
          amount: eur(item.cost),
          payer:
            item.payerId === '__fund__'
              ? { kind: 'fund' }
              : {
                  kind: 'member',
                  memberId: order[c.input.travelers.findIndex((t) => t.id === item.payerId)]!,
                },
          participants: item.participantIds.map(
            (p) => order[c.input.travelers.findIndex((t) => t.id === p)]!,
          ),
          kind: item.status === 'paid' || item.status === 'reserved' ? 'actual' : 'planned',
        })),
        payments: settlement.simplified.map((t) => ({ from: t.from, to: t.to, amount: t.amount })),
        imputedContributions: computeFundStatement({
          ...fund,
          spent,
          memberOrder: order,
        }).members.map((p) => ({ memberId: p.memberId, amount: p.imputed })),
      });
      expect(settled.settled).toBe(true);
      expect(settled.pairwise).toEqual([]);
    }
  });
});

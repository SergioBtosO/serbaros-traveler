import cases from '../../../../../../docs/testing/casos-financieros-S00.json';
import type { Currency } from '@/shared/kernel/domain/currency';
import { convertMoney, LEGACY_2026_11 } from '@/shared/kernel/domain/exchange-rates';
import type { BookingItemId, MemberId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal, type Money } from '@/shared/kernel/domain/money';
import { expenseTotals } from './balance';
import { rateBetween, toCalculationCurrency, applyRate } from './exchange';
import type { ExpensePayer } from './expense';
import {
  calculateSettlement,
  balanceStanding,
  type PaymentFlow,
  type SettlementExpense,
  type SettlementInput,
  type Transfer,
} from './settlement-calculator';

/**
 * TV1-035: saldos y liquidación cuadran con los casos aprobados de S00 (TV1-004,
 * `docs/testing/casos-financieros-S00.json`): BAL-01..03, LIM-01..03 y PER-01 (la parte del Balance).
 * Los resultados esperados se leen del propio JSON (`v1Expected`), así que el test no puede
 * desalinearse de los casos. Si un caso no cuadra, no se cambia el JSON: se avisa al PO.
 */

interface FixtureItem {
  readonly id: string;
  readonly status: 'pending' | 'reserved' | 'paid';
  readonly cost: number;
  readonly currency: Currency;
  readonly payerId: string;
  readonly participantIds: readonly string[];
}

interface Case {
  readonly id: string;
  readonly input: Record<string, unknown> & {
    readonly items?: readonly FixtureItem[];
    readonly travelers?: readonly { readonly id: string }[];
  };
  readonly v1Expected: Record<string, unknown>;
}

const byId = (id: string): Case =>
  (cases as unknown as { cases: Case[] }).cases.find((c) => c.id === id)!;

/** «38.33 EUR» o «-38.33» (EUR) → Money. */
function parse(value: string): Money {
  const [amount, currency = 'EUR'] = value.split(' ');
  const parsed = moneyFromDecimal(Number(amount), currency as Currency);
  if (!parsed.ok) throw new Error(value);
  return parsed.value;
}

const id = (value: string) => value as MemberId;

function payerOf(payerId: string): ExpensePayer {
  if (payerId === '__fund__') return { kind: 'fund' };
  return payerId ? { kind: 'member', memberId: id(payerId) } : { kind: 'none' };
}

/** Partida del caso → gasto en EUR (D-03/D-14: real si está reservada o pagada **con pagador**). */
function toExpense(item: FixtureItem): SettlementExpense {
  const cost = parse(`${item.cost} ${item.currency}`);
  const payer = payerOf(item.payerId);
  const actual = item.status !== 'pending' && payer.kind !== 'none';
  return {
    itemId: item.id as BookingItemId,
    amount: toCalculationCurrency(cost, null, LEGACY_2026_11),
    payer,
    participants: item.participantIds.map(id),
    kind: actual ? 'actual' : 'planned',
  };
}

function inputOf(
  c: Case,
  extra: Partial<SettlementInput> = {},
  travelers = c.input.travelers ?? [],
): SettlementInput {
  return {
    members: travelers.map((t) => id(t.id)),
    expenses: (c.input.items ?? []).map(toExpense),
    payments: [],
    imputedContributions: [],
    ...extra,
  };
}

function netsOf(settlement: ReturnType<typeof calculateSettlement>): Record<string, Money> {
  return Object.fromEntries(settlement.balances.map((b) => [b.memberId, b.net]));
}

const expectedNets = (nets: Record<string, string>): Record<string, Money> =>
  Object.fromEntries(Object.entries(nets).map(([k, v]) => [k, parse(v)]));

interface ExpectedTransfer {
  readonly from: string;
  readonly to: string;
  readonly amount: string;
}

const plain = (transfers: readonly Transfer[]) =>
  transfers.map((t) => ({ from: t.from, to: t.to, amount: t.amount }));
const expectedTransfers = (transfers: readonly ExpectedTransfer[]) =>
  transfers.map((t) => ({ from: t.from, to: t.to, amount: parse(t.amount) }));

const pay = (from: string, to: string, amount: Money): PaymentFlow => ({
  from: id(from),
  to: id(to),
  amount,
});

describe('Casos financieros de S00 en el Balance (TV1-035)', () => {
  it('BAL-01: cuotas con céntimo sobrante por orden de alta, simplificada y uno a uno', () => {
    const c = byId('BAL-01');
    const e = c.v1Expected as {
      shares: Record<string, string>;
      net: Record<string, string>;
      simplifiedTransfers: ExpectedTransfer[];
      pairwiseTransfers: ExpectedTransfer[];
      totalPending: string;
    };
    const s = calculateSettlement(inputOf(c));
    expect(Object.fromEntries(s.balances.map((b) => [b.memberId, b.share]))).toEqual(
      expectedNets(e.shares),
    );
    expect(netsOf(s)).toEqual(expectedNets(e.net));
    expect(plain(s.simplified)).toEqual(expectedTransfers(e.simplifiedTransfers));
    expect(plain(s.pairwise)).toEqual(expectedTransfers(e.pairwiseTransfers));
    expect(s.pending).toEqual(parse(e.totalPending));
    expect(s.balances.reduce((sum, b) => sum + b.net.amountMinor, 0)).toBe(0);
    expect(s.settled).toBe(false);
  });

  it('BAL-02: pagos «total» con el pendiente exacto; los saldos quedan en 0 (sin residuos)', () => {
    const c = byId('BAL-02');
    const e = c.v1Expected as Record<
      'step1' | 'step2' | 'step3',
      {
        net: Record<string, string>;
        transfers?: ExpectedTransfer[];
        prefill?: string;
        settledBanner?: boolean;
      }
    >;
    const step1 = calculateSettlement(inputOf(c));
    expect(netsOf(step1)).toEqual(expectedNets(e.step1.net));
    expect(plain(step1.simplified)).toEqual(expectedTransfers(e.step1.transfers!));

    const prefillB = step1.simplified.find((t) => t.from === 'B')!.amount;
    expect(prefillB).toEqual(parse(e.step2.prefill!));
    const payments = [pay('B', 'A', prefillB)];
    const step2 = calculateSettlement(inputOf(c, { payments }));
    expect(netsOf(step2)).toEqual(expectedNets(e.step2.net));

    const prefillC = step2.simplified.find((t) => t.from === 'C')!.amount;
    expect(prefillC).toEqual(parse(e.step3.prefill!));
    const step3 = calculateSettlement(
      inputOf(c, { payments: [...payments, pay('C', 'A', prefillC)] }),
    );
    expect(netsOf(step3)).toEqual(expectedNets(e.step3.net));
    expect(step3.simplified).toEqual([]);
    expect(step3.settled).toBe(e.step3.settledBanner);
    expect(step3.balances.map((b) => balanceStanding(b.net))).toEqual([
      'settled',
      'settled',
      'settled',
    ]);
  });

  it('BAL-03: convierte a EUR antes de repartir; la transferencia y el pago en COP cuadran', () => {
    const c = byId('BAL-03');
    const e = c.v1Expected as {
      G2Eur: string;
      shares: { G2: Record<string, string> };
      net: Record<string, string>;
      transfer: { from: string; to: string; amount: string; displayCOP: string };
      paymentPrefill: string;
      afterPayment: { net: Record<string, string>; settledBanner: boolean };
    };
    const input = inputOf(c);
    expect(input.expenses[1].amount).toEqual(parse(`${e.G2Eur} EUR`));
    const s = calculateSettlement(input);
    expect(netsOf(s)).toEqual(expectedNets(e.net));
    expect(plain(s.simplified)).toEqual(expectedTransfers([e.transfer]));

    const inCop = convertMoney(s.simplified[0].amount, 'COP', LEGACY_2026_11);
    expect(inCop).toEqual(parse(`${e.transfer.displayCOP} COP`));
    expect(inCop).toEqual(parse(e.paymentPrefill));
    // El pago se guarda en COP con su tasa y se convierte una sola vez (D-48).
    const paid = applyRate(inCop, rateBetween(LEGACY_2026_11, 'COP', 'EUR'));
    const after = calculateSettlement(inputOf(c, { payments: [pay('B', 'A', paid)] }));
    expect(netsOf(after)).toEqual(expectedNets(e.afterPayment.net));
    expect(after.settled).toBe(e.afterPayment.settledBanner);
  });

  it('LIM-01 (D-16): la baja conserva su saldo, cobra y queda en 0 tras el pago', () => {
    const c = byId('LIM-01');
    const e = c.v1Expected as {
      travelers: { id: string }[];
      net: Record<string, string>;
      simplifiedTransfers: ExpectedTransfer[];
      settledBanner: boolean;
    };
    const input = inputOf(c, {}, e.travelers);
    const s = calculateSettlement(input);
    expect(netsOf(s)).toEqual(expectedNets(e.net));
    expect(plain(s.simplified)).toEqual(expectedTransfers(e.simplifiedTransfers));
    expect(s.settled).toBe(e.settledBanner);

    const after = calculateSettlement({ ...input, payments: [pay('C', 'B', parse('30.00'))] });
    expect(netsOf(after)).toEqual(expectedNets({ A: '0.00', B: '0.00', C: '0.00' }));
    expect(after.settled).toBe(true);
  });

  it('LIM-02 (D-14): el gasto sin pagador es previsto y no se reparte; el de 0 € no reparte nada', () => {
    const c = byId('LIM-02');
    const e = c.v1Expected as {
      totalReal: string;
      totalForecast: string;
      net: Record<string, string>;
      simplifiedTransfers: ExpectedTransfer[];
    };
    const input = inputOf(c);
    const s = calculateSettlement(input);
    expect(netsOf(s)).toEqual(expectedNets(e.net));
    expect(plain(s.simplified)).toEqual(expectedTransfers(e.simplifiedTransfers));
    expect(expenseTotals(input.expenses)).toEqual({
      actual: parse(e.totalReal),
      planned: parse(e.totalForecast),
    });
  });

  it('LIM-03 (D-04): con una sola persona, el aporte imputado deja el saldo en 0', () => {
    const c = byId('LIM-03');
    const e = c.v1Expected as {
      imputedContribution: Record<string, string>;
      net: Record<string, string>;
      settledBanner: boolean;
    };
    const imputedContributions = Object.entries(e.imputedContribution).map(([k, v]) => ({
      memberId: id(k),
      amount: parse(v),
    }));
    const s = calculateSettlement(inputOf(c, { imputedContributions }));
    expect(netsOf(s)).toEqual(expectedNets(e.net));
    expect(s.settled).toBe(e.settledBanner);
    expect(s.fundSpent).toEqual(parse('40.00'));
  });

  it('PER-01 (D-01): el Balance reparte entre los registrados, no entre las personas efectivas', () => {
    const c = byId('PER-01');
    const e = c.v1Expected as Record<'a' | 'b' | 'c', { balanceSplit: number | string }>;
    const scenarios = c.input['scenarios'] as Record<'a' | 'b' | 'c', { id: string }[]>;
    for (const key of ['a', 'b'] as const) {
      const members = scenarios[key].map((t) => id(t.id));
      // Una partida sin reparto manual: bookings la reparte entre todos los registrados (C3).
      const s = calculateSettlement({
        members,
        expenses: [
          {
            itemId: 'G' as BookingItemId,
            amount: parse('90.00'),
            payer: { kind: 'member', memberId: members[0] },
            participants: members,
            kind: 'actual',
          },
        ],
        payments: [],
        imputedContributions: [],
      });
      expect(s.balances.filter((b) => b.share.amountMinor > 0)).toHaveLength(
        e[key].balanceSplit as number,
      );
    }
    const empty = calculateSettlement({
      members: [],
      expenses: [],
      payments: [],
      imputedContributions: [],
    });
    expect(e.c.balanceSplit).toBe('sin saldos');
    expect(empty.balances).toEqual([]);
    expect(empty.settled).toBe(true);
  });
});

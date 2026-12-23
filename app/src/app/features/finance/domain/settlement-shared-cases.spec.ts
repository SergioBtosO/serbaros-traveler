import approved from '../../../../../../docs/testing/casos-financieros-S10.json';
import random from '../../../../../../docs/testing/casos-financieros-S10-aleatorios.json';
import type { BookingItemId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import {
  LEGACY_2026_11,
  type AppliedExchangeRate,
  type ExchangeRateTable,
} from '@/shared/kernel/domain/exchange-rates';
import type { Contribution } from './contribution';
import type { ExpenseCategory } from './finance-vocabulary';
import { categoryTotals, expenseTotals, refundsTotal } from './balance';
import {
  applyRate,
  rateBetween,
  toCalculationCurrency,
  tripRateTable,
  type TripRates,
} from './exchange';
import { computeFundStatement } from './fund-refund-calculator';
import {
  calculateSettlement,
  type PaymentFlow,
  type SettlementExpense,
  type SettlementInput,
  type Transfer,
} from './settlement-calculator';

/**
 * Los casos que la app comparte con `api/` (D-88, D-129): formato en `docs/testing/casos-financieros-S10.md`.
 * `api/` los ejecuta en `FinancialCasesTest`. Si uno no cuadra, no se cambia el JSON: se avisa al PO.
 */
interface SharedCase {
  readonly id?: string;
  readonly description?: string;
  readonly rates: TripRates | null;
  readonly members: SettlementInput['members'];
  readonly expenses: readonly (Omit<SettlementExpense, 'itemId' | 'payer'> & {
    readonly category: ExpenseCategory;
    readonly payer: string | null;
    readonly appliedRate: AppliedExchangeRate | null;
  })[];
  readonly payments: readonly (PaymentFlow & {
    readonly appliedRate: AppliedExchangeRate | null;
  })[];
  readonly contributions: readonly {
    readonly memberId: SettlementInput['members'][number];
    readonly amount: Money;
    readonly status: 'paid' | 'pending';
    readonly appliedRate: AppliedExchangeRate | null;
  }[];
  readonly expected: unknown;
}

const cases = [...approved.cases, ...random.cases] as unknown as readonly SharedCase[];

function tableOf(rates: TripRates | null): ExchangeRateTable {
  if (!rates) return LEGACY_2026_11;
  const table = tripRateTable('trip-1', rates);
  if (!table) throw new Error('El caso trae tasas no válidas');
  return table;
}

function solve(c: SharedCase) {
  const table = tableOf(c.rates);
  const toEur = (amount: Money, rate: AppliedExchangeRate | null) =>
    applyRate(amount, rate ?? rateBetween(table, amount.currency, 'EUR'));
  const expenses = c.expenses.map(({ appliedRate, payer, ...e }) => ({
    ...e,
    itemId: 'x' as BookingItemId,
    amount: toCalculationCurrency(
      e.amount,
      appliedRate,
      e.kind === 'actual' ? LEGACY_2026_11 : table,
    ),
    payer:
      payer === 'fund'
        ? { kind: 'fund' as const }
        : payer
          ? { kind: 'member' as const, memberId: payer as SettlementInput['members'][number] }
          : { kind: 'none' as const },
  }));
  const payments = c.payments.map(({ from, to, amount, appliedRate }) => ({
    from,
    to,
    amount: toEur(amount, appliedRate),
  }));
  const base = { members: c.members, expenses, payments };
  const fund = computeFundStatement({
    closed: false,
    // El cálculo solo mira la persona, el estado y el importe en EUR.
    contributions: c.contributions.map(({ memberId, status, amount, appliedRate }) => ({
      memberId,
      status,
      amountEur: toEur(amount, appliedRate),
    })) as unknown as readonly Contribution[],
    spent: calculateSettlement({ ...base, imputedContributions: [] }).fundSpent,
    memberOrder: c.members,
  });
  const settlement = calculateSettlement({
    ...base,
    imputedContributions: fund.members.map((m) => ({ memberId: m.memberId, amount: m.imputed })),
  });
  const minor = (money: Money) => money.amountMinor;
  const transfer = (t: Transfer) => [t.from, t.to, minor(t.amount), minor(t.alreadyPaid)];
  const totals = expenseTotals(expenses);
  return {
    balances: settlement.balances.map((b) => [
      b.memberId,
      ...[b.paid, b.imputedContribution, b.share, b.sent, b.received, b.net].map(minor),
    ]),
    simplified: settlement.simplified.map(transfer),
    pairwise: settlement.pairwise.map(transfer),
    pending: minor(settlement.pending),
    settled: settlement.settled,
    actual: minor(totals.actual),
    planned: minor(totals.planned),
    refunds: minor(refundsTotal(expenses)),
    categories: categoryTotals(expenses).map((t) => [t.category, minor(t.amount), t.percent]),
    fund: {
      contributed: minor(fund.contributed),
      pending: minor(fund.pending),
      spent: minor(fund.spent),
      balance: minor(fund.balance),
      unallocatedDeficit: minor(fund.unallocatedDeficit),
      positions: fund.members.map((m) => [
        m.memberId,
        ...[m.contributed, m.pending, m.refundShare, m.imputed].map(minor),
      ]),
    },
  };
}

describe('Casos financieros compartidos con api/ (D-88)', () => {
  it('están los 24 escritos y los 150 generados', () => {
    expect(cases).toHaveLength(174);
  });

  it.each(cases.map((c, index) => [c.id ?? `aleatorio ${index}`, c] as const))('%s', (_, c) => {
    expect(solve(c)).toEqual(c.expected);
  });
});

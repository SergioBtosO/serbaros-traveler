import type { ExchangeRateProvider } from '@/shared/kernel/application/exchange-rate-provider';
import type { Currency } from '@/shared/kernel/domain/currency';
import { LEGACY_2026_11, type ExchangeRateTable } from '@/shared/kernel/domain/exchange-rates';
import type { TripId } from '@/shared/kernel/domain/ids';
import { zeroMoney, type Money } from '@/shared/kernel/domain/money';
import {
  categoryTotals,
  expenseTotals,
  refundsTotal,
  type CategoryTotal,
  type ExpenseTotals,
} from '../domain/balance';
import { CALCULATION_CURRENCY, toCalculationCurrency } from '../domain/exchange';
import type { Expense } from '../domain/expense';
import { paymentInEur, type Payment } from '../domain/payment';
import {
  calculateSettlement,
  type Settlement,
  type SettlementExpense,
} from '../domain/settlement-calculator';
import type { ExpenseSource } from './expense-source';
import type { FinanceMember, FinanceTripReader } from './finance-ports';
import type { FundBalanceSnapshot, FundBalanceSource } from './fund-balance-source';
import type { PaymentsWorkspace } from './payments-workspace';

/** Un gasto del Balance: la partida y su importe en EUR (P26). */
export interface BalanceExpense extends Expense {
  readonly amountEur: Money;
}

/** Vista del Balance de un viaje (P25, P26): todo en EUR; la pantalla lo muestra en `displayCurrency`. */
export interface TripBalance {
  readonly tripId: TripId;
  readonly members: readonly FinanceMember[];
  readonly displayCurrency: Currency;
  /** Tabla del viaje (D-48): para mostrar en la moneda de presupuesto y pre-rellenar pagos. */
  readonly table: ExchangeRateTable;
  readonly settlement: Settlement;
  readonly totals: ExpenseTotals;
  readonly refundsEur: Money;
  readonly categories: readonly CategoryTotal[];
  readonly expenses: readonly BalanceExpense[];
  /** Del más reciente al más antiguo (legacy l. 10610). */
  readonly payments: readonly Payment[];
  readonly paymentsEur: Money;
  readonly fund: FundBalanceSnapshot;
  /** RN-60: registrar pagos necesita al menos 2 integrantes (LIM-03). */
  readonly canRegisterPayment: boolean;
}

/**
 * Consulta GetTripBalanceQuery (P25/P26). Convierte cada gasto y pago a EUR con su tasa guardada
 * (D-48; sin tasa, `legacy-2026-11` para lo real y la tabla del viaje para lo previsto) y calcula los
 * saldos con `SettlementCalculator`. El aporte imputado lo pide al fondo con el gasto real del fondo
 * (D-04, D-15). `null` si el viaje no existe.
 */
export class GetTripBalanceQuery {
  constructor(
    private readonly trips: FinanceTripReader,
    private readonly expenses: ExpenseSource,
    private readonly payments: PaymentsWorkspace,
    private readonly rates: ExchangeRateProvider,
    private readonly fund: FundBalanceSource,
  ) {}

  async execute(tripId: TripId): Promise<TripBalance | null> {
    const trip = await this.trips.read(tripId);
    if (!trip) return null;
    const [set, payments, table] = await Promise.all([
      this.expenses.list(tripId),
      this.payments.list(tripId),
      this.rates.forTrip(tripId),
    ]);
    const expenses: BalanceExpense[] = set.expenses.map((e) => ({
      ...e,
      amountEur: toCalculationCurrency(
        e.amount,
        e.appliedRate,
        e.kind === 'actual' ? LEGACY_2026_11 : table,
      ),
    }));
    const settlementExpenses: SettlementExpense[] = expenses.map((e) => ({
      itemId: e.itemId,
      amount: e.amountEur,
      payer: e.payer,
      participants: e.participants,
      ...(e.split && e.split.kind !== 'equal' ? { split: e.split } : {}),
      ...(e.direction === 'income' ? { direction: 'income' as const } : {}),
      kind: e.kind,
    }));
    const flows = payments.map((p) => ({ from: p.from, to: p.to, amount: paymentInEur(p) }));
    const members = trip.members.map((m) => m.id);
    const base = { members, expenses: settlementExpenses, payments: flows };
    // Primero el gasto real del fondo (mismo filtro que el reparto), luego el aporte imputado (D-15).
    const fundSpent = calculateSettlement({ ...base, imputedContributions: [] }).fundSpent;
    const fund = await this.fund.forTrip(tripId, fundSpent, members);
    const settlement = calculateSettlement({ ...base, imputedContributions: fund.imputed });
    return {
      tripId,
      members: trip.members,
      displayCurrency: trip.displayCurrency,
      table,
      settlement,
      totals: expenseTotals(settlementExpenses),
      refundsEur: refundsTotal(settlementExpenses),
      categories: categoryTotals(expenses.map((e) => ({ ...e, amount: e.amountEur }))),
      expenses,
      payments: [...payments].reverse(),
      paymentsEur: flows.reduce(
        (sum, f) => ({ ...sum, amountMinor: sum.amountMinor + f.amount.amountMinor }),
        zeroMoney(CALCULATION_CURRENCY),
      ),
      fund,
      canRegisterPayment: trip.members.length >= 2,
    };
  }
}

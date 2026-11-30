import type { Money } from '@/shared/kernel/domain/money';
import { CALCULATION_CURRENCY } from './exchange';
import { EXPENSE_CATEGORIES, type ExpenseCategory } from './finance-vocabulary';
import type { SettlementExpense } from './settlement-calculator';

/**
 * Cifras del Balance que no son saldos: gasto real y previsto (D-03/D-14, RN-55) y el control de
 * gastos por categoría (P26). Importes en EUR (D-48), ya convertidos con la tasa de cada partida.
 */

const eur = (amountMinor: number): Money => ({
  amountMinor: amountMinor + 0,
  currency: CALCULATION_CURRENCY,
});

/** Gasto real (entra en saldos) y previsto (pendiente o sin pagador), D-03/D-14. */
export interface ExpenseTotals {
  readonly actual: Money;
  readonly planned: Money;
}

export function expenseTotals(expenses: readonly Pick<SettlementExpense, 'amount' | 'kind'>[]) {
  let actual = 0;
  let planned = 0;
  for (const e of expenses) {
    if (e.kind === 'actual') actual += e.amount.amountMinor;
    else planned += e.amount.amountMinor;
  }
  return { actual: eur(actual), planned: eur(planned) } satisfies ExpenseTotals;
}

/** Gasto real por categoría (barras de «Control de gastos», legacy l. 10657-10741). */
export interface CategoryTotal {
  readonly category: ExpenseCategory;
  readonly amount: Money;
  /** Porcentaje entero sobre el gasto real, half-up (D-13, R5). */
  readonly percent: number;
}

export function categoryTotals(
  expenses: readonly (Pick<SettlementExpense, 'amount' | 'kind'> & {
    readonly category: ExpenseCategory;
  })[],
): readonly CategoryTotal[] {
  const sums = new Map<ExpenseCategory, number>(EXPENSE_CATEGORIES.map((c) => [c, 0]));
  for (const e of expenses) {
    if (e.kind === 'actual') sums.set(e.category, sums.get(e.category)! + e.amount.amountMinor);
  }
  const total = [...sums.values()].reduce((a, b) => a + b, 0);
  return EXPENSE_CATEGORIES.map((category) => {
    const amount = sums.get(category)!;
    return {
      category,
      amount: eur(amount),
      percent: total > 0 ? Math.floor((amount * 100) / total + 0.5) : 0,
    };
  });
}

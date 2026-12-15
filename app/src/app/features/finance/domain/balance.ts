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

export function expenseTotals(
  expenses: readonly Pick<SettlementExpense, 'amount' | 'kind' | 'direction'>[],
) {
  let actual = 0;
  let planned = 0;
  for (const e of expenses) {
    const delta = (e.direction === 'income' ? -1 : 1) * e.amount.amountMinor;
    if (e.kind === 'actual') actual += delta;
    else planned += delta;
  }
  return { actual: eur(actual), planned: eur(planned) } satisfies ExpenseTotals;
}

/** Suma de ingresos y devoluciones reales en EUR (P25/P26). */
export function refundsTotal(
  expenses: readonly Pick<SettlementExpense, 'amount' | 'kind' | 'direction'>[],
): Money {
  let total = 0;
  for (const e of expenses) {
    if (e.kind === 'actual' && e.direction === 'income') total += e.amount.amountMinor;
  }
  return eur(total);
}

/** Gasto real por categoría (barras de «Control de gastos», legacy l. 10657-10741). */
export interface CategoryTotal {
  readonly category: ExpenseCategory;
  readonly amount: Money;
  /** Porcentaje entero sobre el gasto real neto positivo, half-up (D-13, R5). */
  readonly percent: number;
}

export function categoryTotals(
  expenses: readonly (Pick<SettlementExpense, 'amount' | 'kind' | 'direction'> & {
    readonly category: ExpenseCategory;
  })[],
): readonly CategoryTotal[] {
  const sums = new Map<ExpenseCategory, number>(EXPENSE_CATEGORIES.map((c) => [c, 0]));
  for (const e of expenses) {
    if (e.kind === 'actual') {
      const delta = (e.direction === 'income' ? -1 : 1) * e.amount.amountMinor;
      sums.set(e.category, sums.get(e.category)! + delta);
    }
  }
  const positiveTotal = [...sums.values()].reduce((a, b) => a + Math.max(0, b), 0);
  return EXPENSE_CATEGORIES.map((category) => {
    const amount = sums.get(category)!;
    const positive = Math.max(0, amount);
    return {
      category,
      amount: eur(amount),
      percent: positiveTotal > 0 ? Math.floor((positive * 100) / positiveTotal + 0.5) : 0,
    };
  });
}

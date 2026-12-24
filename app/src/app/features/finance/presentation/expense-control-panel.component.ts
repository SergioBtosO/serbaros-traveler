import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePaperclip, lucidePlus } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import type { MemberId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import type { Expense } from '../domain/expense';
import { EXPENSE_CATEGORIES, type ExpenseCategory } from '../domain/finance-vocabulary';
import { EXPENSE_CATEGORY_COPY, formatEurInDisplay } from './balance-labels';
import { BalanceStore } from './balance.store';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/**
 * Pestaña «Control de gastos» de Balance (P26, D-03, D-13 R5, D-14, RN-55): distribución del
 * gasto real por categoría, resumen real vs. previsto, alta rápida de gasto y listado filtrable.
 */
@Component({
  selector: 'tr-expense-control-panel',
  imports: [RouterLink, NgIcon, ZardButtonComponent],
  viewProviders: [provideIcons({ lucidePaperclip, lucidePlus })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './expense-control-panel.component.html',
})
export class ExpenseControlPanelComponent {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(BalanceStore);
  readonly addExpense = output<void>();
  readonly openReceipt = output<Expense>();
  protected readonly categories = EXPENSE_CATEGORIES;
  protected readonly categoryCopy = EXPENSE_CATEGORY_COPY;

  protected formatEur(money: Money): string {
    const b = this.store.balance();
    if (!b) return formatAmount(money);
    return formatEurInDisplay(money, b.displayCurrency, b.table);
  }

  protected formatOriginal(money: Money): string {
    return formatAmount(money);
  }

  protected countForCategory(cat: ExpenseCategory): number {
    const b = this.store.balance();
    if (!b) return 0;
    return b.expenses.filter((e) => e.category === cat && e.kind === 'actual').length;
  }

  protected payerLabel(e: Expense): string {
    if (e.payer.kind === 'fund') {
      return e.direction === 'income' ? 'Recibió: Fondo común' : 'Fondo común';
    }
    if (e.payer.kind === 'none') return 'Sin pagador';
    const verb = e.direction === 'income' ? 'Recibió' : 'Pagó';
    return `${verb}: ${this.store.memberName(e.payer.memberId)}`;
  }

  protected splitSummary(e: Expense): string | null {
    const s = e.split;
    if (!s || s.kind === 'equal') return null;
    if (s.kind === 'shares') {
      const detail = s.entries
        .map((entry) => `${this.store.memberName(entry.memberId)} ${entry.shares}×`)
        .join(' · ');
      return `Por partes: ${detail}`;
    }
    const detail = s.entries
      .map(
        (entry) =>
          `${this.store.memberName(entry.memberId)} ${formatAmount({ amountMinor: entry.amountMinor, currency: e.amount.currency })}`,
      )
      .join(' · ');
    return `Por importes: ${detail}`;
  }

  protected onCategoryChange(value: string): void {
    this.store.categoryFilter.set(value === 'all' ? 'all' : (value as ExpenseCategory));
  }

  protected onPayerChange(value: string): void {
    this.store.payerFilter.set(value as 'all' | '__fund__' | MemberId);
  }
}

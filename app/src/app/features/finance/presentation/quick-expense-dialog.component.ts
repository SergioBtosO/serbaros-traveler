import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import { ZardInputComponent } from '@/shared/components/input';
import { RECEIPT_ACCEPT, RECEIPT_MAX_BYTES } from '@/shared/kernel/application/receipt-validation';
import { CURRENCIES, currencyInputStep, type Currency } from '@/shared/kernel/domain/currency';
import type { MemberId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal } from '@/shared/kernel/domain/money';
import { parseLocalDate } from '@/shared/kernel/domain/time';
import {
  ExpenseSplitEditorComponent,
  initialSplitEditorValue,
  resolveSplitEditorValue,
  type SplitEditorValue,
} from '@/shared/ui/expense-split-editor.component';
import type { QuickExpensePayer } from '../application/expense-recorder';
import type { FinanceMember } from '../application/finance-ports';
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type ExpenseDirection,
} from '../domain/finance-vocabulary';
import { EXPENSE_CATEGORY_COPY } from './balance-labels';
import { BalanceStore } from './balance.store';

interface QuickExpenseFormState {
  direction: ExpenseDirection;
  title: string;
  amount: string;
  currency: Currency;
  payer: string;
  category: ExpenseCategory;
  split: SplitEditorValue;
  date: string;
  notes: string;
  receiptFile: File | null;
  receiptName: string;
}

const FUND = '__fund__';

/**
 * Alta rápida de gasto real desde Balance (con comprobante opcional ADR-017). Se habilita siempre
 * que el viaje tenga al menos 1 integrante activo, incluso en borrador de Reservas.
 */
@Component({
  selector: 'tr-quick-expense-dialog',
  imports: [
    ...ZardDialogImports,
    ExpenseSplitEditorComponent,
    ZardButtonComponent,
    ZardInputComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './quick-expense-dialog.component.html',
})
export class QuickExpenseDialogComponent {
  protected readonly store = inject(BalanceStore);

  readonly visible = model(false);
  readonly members = input.required<readonly FinanceMember[]>();
  readonly displayCurrency = input.required<Currency>();
  readonly routeApproved = input.required<boolean>();

  protected readonly currencies = CURRENCIES;
  protected readonly currencyInputStep = currencyInputStep;
  protected readonly categories = EXPENSE_CATEGORIES;
  protected readonly categoryCopy = EXPENSE_CATEGORY_COPY;
  protected readonly fund = FUND;
  protected readonly receiptAccept = RECEIPT_ACCEPT;
  protected readonly formError = signal<string | null>(null);
  protected readonly detailsOpen = signal(false);

  protected readonly activeMembers = computed(() =>
    this.members().filter((m) => m.status !== 'inactive'),
  );

  protected readonly form = signal<QuickExpenseFormState>({
    direction: 'expense',
    title: '',
    amount: '',
    currency: 'EUR',
    payer: '',
    category: 'food',
    split: initialSplitEditorValue([]),
    date: '',
    notes: '',
    receiptFile: null,
    receiptName: '',
  });

  protected readonly parsedTotalMinor = computed(() => {
    const f = this.form();
    const parsed = Number(f.amount.trim().replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    const money = moneyFromDecimal(parsed, f.currency);
    return money.ok && money.value.amountMinor > 0 ? money.value.amountMinor : 0;
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        const active = this.activeMembers();
        const currency = this.displayCurrency();
        this.formError.set(null);
        this.detailsOpen.set(false);
        this.form.set({
          direction: 'expense',
          title: '',
          amount: '',
          currency,
          payer: active[0]?.id ?? FUND,
          category: 'food',
          split: initialSplitEditorValue(
            active.map((m) => m.id),
            undefined,
            currency,
          ),
          date: '',
          notes: '',
          receiptFile: null,
          receiptName: '',
        });
      });
    });
  }

  protected patch(update: Partial<QuickExpenseFormState>): void {
    this.form.update((prev) => ({ ...prev, ...update }));
  }

  protected onReceiptSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0] ?? null;
    if (!file) {
      this.patch({ receiptFile: null, receiptName: '' });
      return;
    }
    if (file.size > RECEIPT_MAX_BYTES) {
      this.formError.set('El recibo pesa más de 5 MB. Elige uno más ligero.');
      this.patch({ receiptFile: null, receiptName: '' });
      inputEl.value = '';
      return;
    }
    this.formError.set(null);
    this.patch({ receiptFile: file, receiptName: file.name });
  }

  protected clearReceipt(inputEl?: HTMLInputElement): void {
    this.patch({ receiptFile: null, receiptName: '' });
    if (inputEl) inputEl.value = '';
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    const f = this.form();
    const title = f.title.trim();
    if (!title) {
      this.formError.set('El concepto es obligatorio.');
      return;
    }
    const parsedNum = Number(f.amount.trim().replace(',', '.'));
    const money = moneyFromDecimal(parsedNum, f.currency);
    if (!money.ok || Number.isNaN(parsedNum) || money.value.amountMinor <= 0) {
      this.formError.set('El importe debe ser mayor que 0.');
      return;
    }
    if (!f.payer) {
      this.formError.set('Indica quién pagó este gasto o elige Fondo común.');
      return;
    }
    const split = resolveSplitEditorValue(
      f.split,
      this.activeMembers(),
      money.value.amountMinor,
      f.currency,
    );
    if (!split.ok) {
      this.formError.set(split.error);
      return;
    }
    const date = f.date ? parseLocalDate(f.date) : null;
    if (f.date && !date) {
      this.formError.set('Revisa la fecha del gasto.');
      return;
    }
    const payer: QuickExpensePayer =
      f.payer === FUND ? { kind: 'fund' } : { kind: 'member', memberId: f.payer as MemberId };
    const receipt = f.receiptFile ? { file: f.receiptFile, name: f.receiptName } : null;
    const err = await this.store.registerQuickExpense({
      category: f.category,
      ...(f.direction === 'income' ? { direction: 'income' as const } : {}),
      title,
      amount: money.value,
      payer,
      participantIds: split.participantIds,
      ...(split.split ? { split: split.split } : {}),
      date,
      notes: f.notes,
      receipt,
    });
    if (err) {
      this.formError.set(err);
      return;
    }
    this.visible.set(false);
  }
}

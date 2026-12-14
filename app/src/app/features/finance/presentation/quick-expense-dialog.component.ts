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
import { CURRENCIES, type Currency } from '@/shared/kernel/domain/currency';
import type { MemberId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal } from '@/shared/kernel/domain/money';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import { parseLocalDate } from '@/shared/kernel/domain/time';
import type { QuickExpensePayer } from '../application/expense-recorder';
import type { FinanceMember } from '../application/finance-ports';
import { EXPENSE_CATEGORIES, type ExpenseCategory } from '../domain/finance-vocabulary';
import { EXPENSE_CATEGORY_COPY } from './balance-labels';
import { BalanceStore } from './balance.store';

interface QuickExpenseFormState {
  title: string;
  amount: string;
  currency: Currency;
  payer: string;
  category: ExpenseCategory;
  participants: readonly MemberId[];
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
  imports: [...ZardDialogImports, ZardButtonComponent, ZardInputComponent],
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
    title: '',
    amount: '',
    currency: 'EUR',
    payer: '',
    category: 'food',
    participants: [],
    date: '',
    notes: '',
    receiptFile: null,
    receiptName: '',
  });

  protected readonly perPersonHint = computed(() => {
    const f = this.form();
    const count = f.participants.length;
    if (count === 0) return '';
    const parsed = Number(f.amount.trim().replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) return '';
    const money = moneyFromDecimal(parsed, f.currency);
    if (!money.ok || money.value.amountMinor <= 0) return '';
    const share = Math.round(money.value.amountMinor / count);
    return `≈ ${formatAmount({ amountMinor: share, currency: f.currency })} / persona (${count})`;
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        const active = this.activeMembers();
        this.formError.set(null);
        this.detailsOpen.set(false);
        this.form.set({
          title: '',
          amount: '',
          currency: this.displayCurrency(),
          payer: active[0]?.id ?? FUND,
          category: 'food',
          participants: active.map((m) => m.id),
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

  protected toggleParticipant(id: MemberId, checked: boolean): void {
    const ids = this.form().participants.filter((p) => p !== id);
    this.patch({ participants: checked ? [...ids, id] : ids });
  }

  protected selectAll(): void {
    this.patch({ participants: this.activeMembers().map((m) => m.id) });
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
    if (f.participants.length === 0) {
      this.formError.set('Selecciona al menos un integrante para repartir el gasto.');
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
      title,
      amount: money.value,
      payer,
      participantIds: f.participants,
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

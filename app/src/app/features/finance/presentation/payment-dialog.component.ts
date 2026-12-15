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
import { Clock } from '@/shared/kernel/application/clock';
import { CURRENCIES, currencyInputStep, type Currency } from '@/shared/kernel/domain/currency';
import type { ExchangeRateTable } from '@/shared/kernel/domain/exchange-rates';
import type { MemberId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal, type Money } from '@/shared/kernel/domain/money';
import { parseLocalDate } from '@/shared/kernel/domain/time';
import type { FinanceMember } from '../application/finance-ports';
import { RECEIPT_ACCEPT } from '../application/payment.use-cases';
import {
  PAYMENT_METHODS,
  PAYMENT_TYPES,
  type PaymentMethod,
  type PaymentType,
} from '../domain/finance-vocabulary';
import { displayDecimalFromEur } from './balance-labels';
import { BalanceStore } from './balance.store';

export interface PaymentDraft {
  readonly fromId?: MemberId;
  readonly toId?: MemberId;
  readonly pendingEur?: Money;
}

interface PaymentFormState {
  from: string;
  to: string;
  type: PaymentType;
  amount: string;
  currency: Currency;
  date: string;
  method: PaymentMethod;
  notes: string;
  receiptFile: File | null;
  receiptName: string;
}

/**
 * Modal M05 «Registrar pago» (RN-60, D-13 R7, D-27, D-48). Pre-rellena el importe exacto del
 * pendiente en la moneda del viaje cuando se abre desde una tarjeta de liquidación.
 */
@Component({
  selector: 'tr-payment-dialog',
  imports: [...ZardDialogImports, ZardButtonComponent, ZardInputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './payment-dialog.component.html',
})
export class PaymentDialogComponent {
  protected readonly store = inject(BalanceStore);
  private readonly clock = inject(Clock);

  readonly visible = model(false);
  readonly members = input.required<readonly FinanceMember[]>();
  readonly displayCurrency = input.required<Currency>();
  readonly table = input.required<ExchangeRateTable>();
  readonly draft = input<PaymentDraft>({});

  protected readonly currencies = CURRENCIES;
  protected readonly currencyInputStep = currencyInputStep;
  protected readonly methods = PAYMENT_METHODS;
  protected readonly types = PAYMENT_TYPES;
  protected readonly receiptAccept = RECEIPT_ACCEPT;
  protected readonly formError = signal<string | null>(null);

  protected readonly form = signal<PaymentFormState>({
    from: '',
    to: '',
    type: 'full',
    amount: '',
    currency: 'EUR',
    date: '',
    method: PAYMENT_METHODS[0],
    notes: '',
    receiptFile: null,
    receiptName: '',
  });

  private fullDefaultAmount = '';

  readonly validSummary = computed(() => {
    const f = this.form();
    return Boolean(f.from && f.to && f.from !== f.to && Number(f.amount.replace(',', '.')) > 0);
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        const list = this.members();
        const d = this.draft();
        const currency = this.displayCurrency();
        const defaultAmount =
          d.pendingEur && d.pendingEur.amountMinor > 0
            ? displayDecimalFromEur(d.pendingEur, currency, this.table())
            : '';
        this.fullDefaultAmount = defaultAmount;
        this.formError.set(null);
        this.form.set({
          from: d.fromId ?? list[0]?.id ?? '',
          to: d.toId ?? list[1]?.id ?? list[0]?.id ?? '',
          type: 'full',
          amount: defaultAmount,
          currency,
          date: this.clock.today(),
          method: PAYMENT_METHODS[0],
          notes: '',
          receiptFile: null,
          receiptName: '',
        });
      });
    });
  }

  protected patch(update: Partial<PaymentFormState>): void {
    this.form.update((prev) => ({ ...prev, ...update }));
  }

  protected selectType(type: PaymentType): void {
    this.form.update((prev) => ({
      ...prev,
      type,
      amount: type === 'full' && this.fullDefaultAmount ? this.fullDefaultAmount : prev.amount,
    }));
  }

  protected onReceiptSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0] ?? null;
    this.patch({ receiptFile: file, receiptName: file?.name ?? '' });
  }

  protected clearReceipt(): void {
    this.patch({ receiptFile: null, receiptName: '' });
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    const f = this.form();
    if (!f.from || !f.to || f.from === f.to) {
      this.formError.set('Quien paga y quien recibe deben ser personas distintas.');
      return;
    }
    const parsedNum = Number(f.amount.trim().replace(',', '.'));
    const money = moneyFromDecimal(parsedNum, f.currency);
    if (!money.ok || money.value.amountMinor <= 0) {
      this.formError.set('El importe debe ser mayor que 0.');
      return;
    }
    const date = parseLocalDate(f.date) ?? this.clock.today();
    const receipt = f.receiptFile ? { file: f.receiptFile, name: f.receiptName } : null;
    const err = await this.store.registerPayment(
      {
        from: f.from as MemberId,
        to: f.to as MemberId,
        amount: money.value,
        type: f.type,
        date,
        method: f.method,
        notes: f.notes,
      },
      receipt,
    );
    if (err) {
      this.formError.set(err);
      return;
    }
    this.visible.set(false);
  }
}

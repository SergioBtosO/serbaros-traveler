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
import type { MemberId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal } from '@/shared/kernel/domain/money';
import { parseLocalDate } from '@/shared/kernel/domain/time';
import type { FundTripMember } from '../../application/fund-ports';
import { PAYMENT_METHODS } from '../../domain/finance-vocabulary';
import { FundStore } from './fund.store';

type PaymentMethod = (typeof PAYMENT_METHODS)[number];

interface ContributionForm {
  memberId: string;
  amount: string;
  currency: Currency;
  date: string;
  method: PaymentMethod;
  notes: string;
}

/** Modal M06 «Aportar al fondo común» (RN-61, D-04, D-16). */
@Component({
  selector: 'tr-fund-contribution-dialog',
  imports: [...ZardDialogImports, ZardButtonComponent, ZardInputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './fund-contribution-dialog.component.html',
})
export class FundContributionDialogComponent {
  protected readonly store = inject(FundStore);
  private readonly clock = inject(Clock);

  readonly visible = model(false);
  readonly contributors = input.required<readonly FundTripMember[]>();

  protected readonly currencies = CURRENCIES;
  protected readonly currencyInputStep = currencyInputStep;
  protected readonly methods = PAYMENT_METHODS;
  protected readonly formError = signal<string | null>(null);
  protected readonly form = signal<ContributionForm>({
    memberId: '',
    amount: '',
    currency: 'EUR',
    date: '',
    method: PAYMENT_METHODS[0],
    notes: '',
  });

  protected readonly validSummary = computed(() => {
    const f = this.form();
    return Boolean(f.memberId && Number(f.amount.replace(',', '.')) > 0);
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        const list = this.contributors();
        this.formError.set(null);
        this.form.set({
          memberId: list[0]?.id ?? '',
          amount: '',
          currency: 'EUR',
          date: this.clock.today(),
          method: PAYMENT_METHODS[0],
          notes: '',
        });
      });
    });
  }

  protected patch(update: Partial<ContributionForm>): void {
    this.form.update((prev) => ({ ...prev, ...update }));
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    const f = this.form();
    if (!f.memberId) {
      this.formError.set('Elige quién hace el aporte.');
      return;
    }
    const parsedNum = Number(f.amount.trim().replace(',', '.'));
    const money = moneyFromDecimal(parsedNum, f.currency);
    if (!money.ok || money.value.amountMinor <= 0) {
      this.formError.set('El importe debe ser mayor que 0.');
      return;
    }
    const err = await this.store.contribute({
      memberId: f.memberId as MemberId,
      amount: money.value,
      date: parseLocalDate(f.date) ?? this.clock.today(),
      method: f.method,
      notes: f.notes,
    });
    if (err) {
      this.formError.set(err);
      return;
    }
    this.visible.set(false);
  }
}

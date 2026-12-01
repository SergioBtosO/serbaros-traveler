import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import type { MemberId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { FundTripMember } from '../../application/fund-ports';
import type { FundPositionView } from '../../application/fund.use-cases';
import { formatFundMoney } from './fund-labels';
import { FundStore } from './fund.store';

/**
 * Diálogo «Registrar reintegro del déficit» (D-51 y D-53):
 * - por defecto, un aporte `pending` por aportante con su parte proporcional (D-15);
 * - si consta quién adelantó el déficit fuera de la app, un aporte `paid` suyo marcado «cubre déficit» (D-53).
 */
@Component({
  selector: 'tr-fund-deficit-dialog',
  imports: [...ZardDialogImports, ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './fund-deficit-dialog.component.html',
})
export class FundDeficitDialogComponent {
  protected readonly store = inject(FundStore);

  readonly visible = model(false);
  readonly deficitEur = input.required<Money>();
  readonly positions = input.required<readonly FundPositionView[]>();
  readonly members = input.required<readonly FundTripMember[]>();

  protected readonly mode = signal<'pending-shares' | 'advanced-by'>('pending-shares');
  protected readonly advancerId = signal<string>('');
  protected readonly formError = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        const hasContributors = this.positions().some((p) => p.refundShare.amountMinor < 0);
        this.mode.set(hasContributors ? 'pending-shares' : 'advanced-by');
        this.advancerId.set(this.members()[0]?.id ?? '');
        this.formError.set(null);
      });
    });
  }

  protected format(money: Money): string {
    return formatFundMoney(money);
  }

  protected absMoney(money: Money): Money {
    return { amountMinor: Math.abs(money.amountMinor), currency: money.currency };
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    const currentMode = this.mode();
    const err =
      currentMode === 'advanced-by'
        ? await this.store.settleDeficit({
            kind: 'advanced-by',
            memberId: this.advancerId() as MemberId,
          })
        : await this.store.settleDeficit({ kind: 'pending-shares' });
    if (err) {
      this.formError.set(err);
      return;
    }
    this.visible.set(false);
  }
}

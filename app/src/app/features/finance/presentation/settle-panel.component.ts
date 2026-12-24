import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeftRight,
  lucideCircleCheck,
  lucidePaperclip,
  lucideTrash2,
} from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import type { MemberId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import type { Payment } from '../domain/payment';
import {
  balanceStanding,
  type MemberBalance,
  type Transfer,
} from '../domain/settlement-calculator';
import { formatEurInDisplay, memberInitials } from './balance-labels';
import { BalanceStore } from './balance.store';
import type { PaymentDraft } from './payment-dialog.component';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/**
 * Pestaña «Liquidar» de Balance (P25, RN-57..RN-60, D-13..D-16, D-50): saldos por integrante,
 * transferencias sugeridas (simplificado o uno a uno) e historial de pagos con comprobante.
 */
@Component({
  selector: 'tr-settle-panel',
  imports: [NgIcon, ZardButtonComponent],
  viewProviders: [
    provideIcons({ lucideArrowLeftRight, lucideCircleCheck, lucidePaperclip, lucideTrash2 }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settle-panel.component.html',
})
export class SettlePanelComponent {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(BalanceStore);

  readonly registerPayment = output<PaymentDraft>();
  readonly deletePayment = output<Payment>();
  readonly openReceipt = output<Payment>();

  protected formatEur(money: Money): string {
    const b = this.store.balance();
    if (!b) return formatAmount(money);
    return formatEurInDisplay(money, b.displayCurrency, b.table);
  }

  protected formatOriginal(money: Money): string {
    return formatAmount(money);
  }

  protected initials(id: MemberId): string {
    return memberInitials(this.store.memberName(id));
  }

  protected colorOf(id: MemberId): string {
    return this.store.memberOf(id)?.color ?? '#94a3b8';
  }

  protected isInactive(id: MemberId): boolean {
    return this.store.memberOf(id)?.status === 'inactive';
  }

  protected standing(m: MemberBalance): 'owed' | 'owes' | 'settled' {
    return balanceStanding(m.net);
  }

  protected standingLabel(m: MemberBalance): string {
    const st = this.standing(m);
    if (st === 'owed') return `Le deben ${this.formatEur(m.net)}`;
    if (st === 'owes') {
      return `Debe ${this.formatEur({ amountMinor: -m.net.amountMinor, currency: m.net.currency })}`;
    }
    return this.store.routeApproved() ? 'Saldado' : 'Proyectado';
  }

  protected netPaymentsOf(m: MemberBalance): Money {
    return {
      amountMinor: m.sent.amountMinor - m.received.amountMinor,
      currency: m.sent.currency,
    };
  }

  protected transferTotal(tr: Transfer): Money {
    return {
      amountMinor: tr.amount.amountMinor + tr.alreadyPaid.amountMinor,
      currency: tr.amount.currency,
    };
  }

  protected transferPercent(tr: Transfer): number {
    const total = tr.amount.amountMinor + tr.alreadyPaid.amountMinor;
    if (total <= 0) return 0;
    return Math.min(100, Math.round((tr.alreadyPaid.amountMinor * 100) / total));
  }
}

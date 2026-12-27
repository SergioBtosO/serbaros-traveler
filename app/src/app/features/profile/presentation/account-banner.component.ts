import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import type { AccountNotice } from '../application/account-session';
import { AccountStore } from './account.store';
import { ACCOUNT_TEXTS } from './account.texts';

type ActionKind = 'enter' | 'leave' | 'reload';
type ActionLabel = 'enter' | 'retry' | 'refresh' | 'finishLeaving';

const ACTIONS: Readonly<
  Record<AccountNotice, { readonly label: ActionLabel; readonly kind: ActionKind }>
> = {
  offline: { label: 'retry', kind: 'reload' },
  unavailable: { label: 'retry', kind: 'reload' },
  'copy-blocked': { label: 'retry', kind: 'reload' },
  'back-online': { label: 'refresh', kind: 'reload' },
  'session-expired': { label: 'enter', kind: 'enter' },
  'session-revoked': { label: 'enter', kind: 'enter' },
  'sign-out-pending': { label: 'finishLeaving', kind: 'leave' },
  'provider-open': { label: 'finishLeaving', kind: 'leave' },
  'login-failed': { label: 'enter', kind: 'enter' },
  'login-expired': { label: 'enter', kind: 'enter' },
  'provider-unavailable': { label: 'enter', kind: 'enter' },
};

/** Aviso del estado de la cuenta (TV2-020), en el shell y en la portada. Sin cuenta no pinta nada. */
@Component({
  selector: 'tr-account-banner',
  imports: [ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './account-banner.component.html',
})
export class AccountBannerComponent {
  protected readonly t = ACCOUNT_TEXTS();
  protected readonly account = inject(AccountStore);
  private readonly document = inject(DOCUMENT);
  protected readonly view = computed(() => {
    const notice = this.account.notice();
    if (!notice) return null;
    const { label, kind } = ACTIONS[notice];
    const copied: Partial<Record<AccountNotice, string>> = this.t.copyNotices;
    return {
      text: (this.account.copying() && copied[notice]) || this.t.notices[notice],
      action: { label: this.t.actions[label], kind },
    };
  });

  protected act(kind: ActionKind): void {
    if (kind === 'reload') this.document.location.reload();
    else void this.account[kind]();
  }
}

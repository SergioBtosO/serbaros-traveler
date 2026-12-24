import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import type { AccountNotice } from '../application/account-session';
import { AccountStore } from './account.store';

interface NoticeView {
  readonly text: string;
  readonly action: { readonly label: string; readonly kind: 'enter' | 'leave' | 'reload' } | null;
}

const ENTER = { label: 'Entrar', kind: 'enter' } as const;
const RETRY = { label: 'Reintentar', kind: 'reload' } as const;

const VIEWS: Readonly<Record<AccountNotice, NoticeView>> = {
  offline: {
    text: 'Sin conexión con tu cuenta. Los viajes de este dispositivo siguen funcionando; los de tu cuenta volverán al recuperar la conexión.',
    action: RETRY,
  },
  unavailable: {
    text: 'Tu cuenta no responde ahora. Los viajes de este dispositivo siguen funcionando.',
    action: RETRY,
  },
  'session-expired': {
    text: 'Tu sesión ha caducado. Entra otra vez para ver los viajes de tu cuenta.',
    action: ENTER,
  },
  'session-revoked': {
    text: 'Tu sesión se cerró desde otro sitio. Entra otra vez para ver los viajes de tu cuenta.',
    action: ENTER,
  },
  'sign-out-pending': {
    text: 'Has salido en este dispositivo, pero falta cerrar la sesión en el servidor. Se intentará otra vez al abrir la app con conexión.',
    action: { label: 'Terminar de salir', kind: 'leave' },
  },
  'provider-open': {
    text: 'Has salido de Traveler, pero la pantalla de acceso puede recordarte en este navegador. En un equipo compartido, termina de salir.',
    action: { label: 'Terminar de salir', kind: 'leave' },
  },
  'login-failed': { text: 'No se pudo entrar en tu cuenta. Inténtalo otra vez.', action: ENTER },
  'login-expired': {
    text: 'La pantalla de acceso estuvo abierta demasiado tiempo. Inténtalo otra vez.',
    action: ENTER,
  },
  'provider-unavailable': {
    text: 'El servicio de acceso no responde ahora. Inténtalo más tarde.',
    action: ENTER,
  },
};

/** Aviso del estado de la cuenta (TV2-020), en el shell y en la portada. Sin cuenta no pinta nada. */
@Component({
  selector: 'tr-account-banner',
  imports: [ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './account-banner.component.html',
})
export class AccountBannerComponent {
  protected readonly account = inject(AccountStore);
  private readonly document = inject(DOCUMENT);
  protected readonly view = computed(() => {
    const notice = this.account.notice();
    return notice ? VIEWS[notice] : null;
  });

  protected act(kind: 'enter' | 'leave' | 'reload'): void {
    if (kind === 'reload') this.document.location.reload();
    else void this.account[kind]();
  }
}

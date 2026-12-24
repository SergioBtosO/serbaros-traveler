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
    text: 'Sin conexión con tu cuenta. Los viajes de este dispositivo siguen funcionando; para cambiar los de tu cuenta hace falta conexión.',
    action: RETRY,
  },
  unavailable: {
    text: 'Tu cuenta no responde ahora. Los viajes de este dispositivo siguen funcionando.',
    action: RETRY,
  },
  'copy-blocked': {
    text: 'Llevas más de 30 días sin conexión con tu cuenta. Por seguridad, sus viajes no se pueden ver hasta que vuelvas a conectarte.',
    action: RETRY,
  },
  'back-online': {
    text: 'Tu cuenta vuelve a responder. Actualiza para ver lo último y poder hacer cambios.',
    action: { label: 'Actualizar', kind: 'reload' },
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

/** Mientras se lee de la copia (TV2-022). */
const COPY_VIEWS: Partial<Record<AccountNotice, NoticeView>> = {
  offline: {
    text: 'Sin conexión. Los viajes de tu cuenta se ven como estaban la última vez y no se pueden cambiar. Si falta alguno, aún no se había guardado aquí. Los de este dispositivo siguen funcionando.',
    action: RETRY,
  },
  unavailable: {
    text: 'Tu cuenta no responde ahora. Sus viajes se ven como estaban la última vez y no se pueden cambiar. Si falta alguno, aún no se había guardado aquí. Los de este dispositivo siguen funcionando.',
    action: RETRY,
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
    if (!notice) return null;
    return (this.account.copying() && COPY_VIEWS[notice]) || VIEWS[notice];
  });

  protected act(kind: 'enter' | 'leave' | 'reload'): void {
    if (kind === 'reload') this.document.location.reload();
    else void this.account[kind]();
  }
}

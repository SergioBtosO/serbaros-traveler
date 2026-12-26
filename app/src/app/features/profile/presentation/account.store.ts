import { DOCUMENT } from '@angular/common';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { UploadedTrips } from '@/shared/kernel/application/uploaded-trips';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { Result } from '@/shared/kernel/domain/result';
import { AccountSession } from '../application/account-session';
import type { AccountPerson } from '../application/account-ports';
import { parseTravelerName } from '../domain/traveler-profile';

/** Cada cuánto se pregunta si vuelve a haber servidor. Solo mientras se lee de la copia. */
const PROBE_EVERY_MS = 60_000;

/** Estado de UI de la cuenta con Signals (TV2-020). Solo invoca `AccountSession`. */
@Injectable()
export class AccountStore {
  private readonly session = inject(AccountSession);
  private readonly uploads = inject(UploadedTrips, { optional: true });
  private readonly state = signal(this.session.state());

  readonly signedIn = computed(() => this.state().signedIn);
  readonly hasAccount = computed(() => this.state().hasAccount);
  readonly person = computed(() => this.state().person);
  readonly notice = computed(() => this.state().notice);
  readonly copying = computed(() => this.state().copying);
  readonly otherCopy = computed(() => this.state().otherCopy);
  /** Ha entrado por primera vez y la cuenta aún no tiene nombre. */
  readonly needsName = computed(() => {
    const { signedIn, person } = this.state();
    return signedIn && person !== null && person.name === null;
  });
  /** Este despliegue tiene cuentas: se puede ofrecer «Entrar». */
  readonly offered = signal(false);
  readonly busy = signal(false);

  constructor() {
    this.session.onChange(() => this.state.set(this.session.state()));
    void this.session.offered().then((offered) => this.offered.set(offered));
    const document = inject(DOCUMENT);
    const recheck = () => {
      if (document.visibilityState !== 'visible') return;
      void this.session.recheck();
      void this.session.probe();
      // Otra pestaña pudo subir el viaje que se está editando en esta.
      void this.uploads?.load().catch(() => undefined);
    };
    const probe = () => void this.session.probe();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') probe();
    }, PROBE_EVERY_MS);
    document.addEventListener('visibilitychange', recheck);
    document.defaultView?.addEventListener('online', probe);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', recheck);
      document.defaultView?.removeEventListener('online', probe);
    });
  }

  start(): Promise<void> {
    return this.session.start();
  }

  availability(): Promise<boolean | null> {
    return this.session.availability();
  }

  loginFailed(code: string): void {
    this.session.loginFailed(code);
  }

  dismiss(): void {
    this.session.dismiss();
  }

  eraseOtherCopies(): Promise<boolean> {
    return this.session.eraseOtherCopies();
  }

  keepOtherCopies(): Promise<void> {
    return this.session.keepOtherCopies();
  }

  /** Va a la pantalla de acceso. Si no puede, el motivo queda en `notice`. */
  enter(): Promise<void> {
    return this.whileBusy(() => this.session.enter());
  }

  leave(): Promise<void> {
    return this.whileBusy(() => this.session.leave());
  }

  async rename(raw: string): Promise<Result<AccountPerson, DomainError>> {
    const name = parseTravelerName(raw);
    return name.ok ? this.session.rename(name.value) : name;
  }

  private async whileBusy(work: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await work();
    } finally {
      this.busy.set(false);
    }
  }
}

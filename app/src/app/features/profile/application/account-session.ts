import type { AccountCopy } from '@/shared/kernel/application/account-copy';
import {
  AccountTrips,
  type AccountProblem,
  type CopyReason,
} from '@/shared/kernel/application/account-trips';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { err, type Result } from '@/shared/kernel/domain/result';
import {
  NO_MARKS,
  type AccountGateway,
  type AccountMarks,
  type AccountMarkStore,
  type AccountNavigator,
  type AccountPerson,
  type AccountSwitch,
} from './account-ports';

/** Lo que hay que contar a la persona sobre su cuenta. */
export type AccountNotice =
  | AccountProblem
  | 'copy-blocked'
  /** Se veía la copia y el servidor vuelve a responder. */
  | 'back-online'
  | 'sign-out-pending'
  | 'provider-open'
  | 'login-failed'
  | 'login-expired'
  | 'provider-unavailable';

export interface AccountState {
  readonly signedIn: boolean;
  /** También con la sesión caducada: el dispositivo sigue unido a esa cuenta. */
  readonly hasAccount: boolean;
  readonly person: AccountPerson | null;
  readonly notice: AccountNotice | null;
  /** Los viajes de la cuenta se leen de la copia y no se pueden cambiar (TV2-022). */
  readonly copying: boolean;
  /** Queda aquí la copia de otra cuenta y falta decidir si se borra (`D-153`). */
  readonly otherCopy: boolean;
}

const LOGIN_ERRORS: Readonly<Record<string, AccountNotice>> = {
  LOGIN_EXPIRED: 'login-expired',
  PROVIDER_UNAVAILABLE: 'provider-unavailable',
};
const HOME = '/viajes';

/**
 * Sesión con cuenta (TV2-020, `D-82`, `D-85`; 07, §2–§4). Es también quien sabe qué viajes viven en la
 * cuenta. **Sin marcas no hace nada**: quien no usa cuenta no envía ninguna petición.
 */
export class AccountSession extends AccountTrips {
  private marks = NO_MARKS;
  private person: AccountPerson | null = null;
  private notice: AccountNotice | null = null;
  private tripIds = new Set<string>();
  private starting: Promise<void> | null = null;
  private saving: Promise<void> = Promise.resolve();
  private copyMode = false;
  private reachable = false;
  private otherCopies: readonly string[] = [];
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly gateway: AccountGateway,
    private readonly store: AccountMarkStore,
    private readonly accountSwitch: AccountSwitch,
    private readonly navigator: AccountNavigator,
    private readonly copy: AccountCopy,
  ) {
    super();
  }

  // ------------------------------------------------------------ viajes de la cuenta

  signedIn(): boolean {
    return this.marks.account !== null && !this.marks.account.ended;
  }

  /** Con la sesión caducada siguen siendo de la cuenta: hay que decirlo, no buscarlos en el dispositivo. */
  has(tripId: string): boolean {
    return this.tripIds.has(tripId);
  }

  /** Solo añade: una lista pedida antes de crear un viaje no puede olvidarlo. */
  listed(tripIds: readonly string[]): void {
    const account = this.marks.account;
    if (!account) return;
    if (!this.copyMode && (this.notice === 'offline' || this.notice === 'unavailable')) {
      this.tell(null);
    }
    if (tripIds.every((id) => this.tripIds.has(id))) return;
    for (const id of tripIds) this.tripIds.add(id);
    void this.save({ ...this.marks, account: { ...account, tripIds: [...this.tripIds] } });
  }

  /** Si se subió desde aquí, su original vuelve a verse (TV2-023). */
  override forgotten(tripId: string): void {
    const account = this.marks.account;
    if (!account || !this.tripIds.delete(tripId)) return;
    void this.save({ ...this.marks, account: { ...account, tripIds: [...this.tripIds] } });
    this.tell(this.notice);
  }

  failed(problem: AccountProblem): void {
    const account = this.marks.account;
    if (!account || account.ended) return;
    if (problem === 'session-expired') {
      void this.save({ ...this.marks, account: { ...account, ended: true } });
    } else if (problem === 'session-revoked') {
      this.forget();
      this.eraseCopy(account.id);
      void this.save({ ...this.marks, account: null });
    }
    this.tell(problem);
  }

  // ------------------------------------------------------------ copia sin conexión (TV2-022)

  override account(): string | null {
    return this.signedIn() ? this.marks.account!.id : null;
  }

  override copying(): boolean {
    return this.copyMode && this.signedIn();
  }

  override startCopying(reason: CopyReason): void {
    if (!this.signedIn()) return;
    if (!this.copyMode) this.reachable = false;
    this.copyMode = true;
    this.tell(reason);
  }

  override recovered(): void {
    if (!this.copyMode) return;
    this.copyMode = false;
    this.tell(null);
  }

  /**
   * Leyendo de la copia, pregunta si el servidor ya responde. Solo avisa: volver a cargar es de la persona,
   * que puede estar leyendo.
   */
  async probe(): Promise<void> {
    const account = this.account();
    if (!account || !this.copyMode || this.reachable) return;
    const answer = await this.gateway.me();
    if (this.account() !== account || !this.copyMode) return;
    if (answer.kind === 'expired') return this.failed('session-expired');
    if (answer.kind === 'revoked') return this.failed('session-revoked');
    if (answer.kind !== 'signed-in') return;
    if (answer.person.id !== account) return this.navigator.open(HOME);
    await this.backOnline(answer.person);
  }

  private async backOnline(person: AccountPerson): Promise<void> {
    this.person = person;
    this.reachable = true;
    this.tell('back-online');
    await this.copy.open(person.id).catch(() => undefined);
  }

  /** La dejó quien no llegó a salir. Lo decide quien usa ahora el navegador, sin saber de quién es. */
  private async lookForOthers(accountId: string): Promise<void> {
    const found = await this.copy.undecided(accountId).catch(() => []);
    if (!found.length || this.account() !== accountId) return;
    this.otherCopies = found;
    this.tell(this.notice);
  }

  /** Devuelve si se borraron. Si no, se vuelve a preguntar la próxima vez. */
  async eraseOtherCopies(): Promise<boolean> {
    try {
      for (const id of this.otherCopies) await this.copy.erase(id);
    } catch {
      return false;
    }
    this.otherCopies = [];
    this.tell(this.notice);
    return true;
  }

  async keepOtherCopies(): Promise<void> {
    const account = this.account();
    const kept = this.otherCopies;
    this.otherCopies = [];
    this.tell(this.notice);
    if (!account) return;
    for (const id of kept) await this.copy.keep(id, account).catch(() => undefined);
  }

  // ------------------------------------------------------------ estado

  state(): AccountState {
    return {
      signedIn: this.signedIn(),
      hasAccount: this.marks.account !== null,
      person: this.person,
      notice: this.notice,
      copying: this.copying(),
      otherCopy: this.signedIn() && this.otherCopies.length > 0,
    };
  }

  override onChange(listener: () => void): void {
    this.listeners.add(listener);
  }

  /** Si se puede ofrecer «Entrar» aquí. */
  async offered(): Promise<boolean> {
    return (await this.accountSwitch.enabled()) === true;
  }

  /** Si este despliegue tiene cuentas; `null` si ahora no se puede saber. */
  availability(): Promise<boolean | null> {
    return this.accountSwitch.enabled();
  }

  dismiss(): void {
    this.tell(null);
  }

  /** La pantalla de acceso devolvió un error (`?authError=`). */
  loginFailed(code: string): void {
    if (this.marks.entering) void this.save({ ...this.marks, entering: false });
    this.tell(LOGIN_ERRORS[code] ?? 'login-failed');
  }

  // ------------------------------------------------------------ arranque

  /**
   * Recupera la sesión al cargar la app, una sola vez. Solo espera a la red al volver de la pantalla de
   * acceso; en el resto de cargas parte de lo guardado y lo comprueba en segundo plano.
   */
  start(): Promise<void> {
    return (this.starting ??= this.begin());
  }

  private async begin(): Promise<void> {
    let marks: AccountMarks;
    try {
      marks = await this.store.read();
    } catch {
      return;
    }
    // Aunque ya nadie use cuenta aquí: la copia de quien no volvió a entrar no se queda para siempre.
    void this.copy.purge(marks.account?.id ?? null).catch(() => undefined);
    if (!marks.entering && !marks.account && !marks.leaving) return;
    if ((await this.accountSwitch.enabled()) === false) return;
    this.marks = marks;
    this.tripIds = new Set(marks.account?.tripIds ?? []);
    if (marks.leaving === 'traveler') {
      this.tell('sign-out-pending');
      void this.finishLeaving();
      return;
    }
    if (marks.leaving === 'provider') {
      if (this.navigator.cameBack()) await this.save({ ...marks, leaving: null });
      else this.tell('provider-open');
    }
    if (marks.entering) await this.arrive();
    else if (marks.account?.ended) this.tell('session-expired');
    else if (marks.account) void this.revalidate(marks.account.id);
  }

  private async arrive(): Promise<void> {
    const answer = await this.gateway.me();
    if (answer.kind === 'signed-in') return this.adopt(answer.person);
    if (answer.kind === 'offline' || answer.kind === 'unavailable') return this.tell(answer.kind);
    await this.save({ ...this.marks, entering: false });
    if (this.marks.account?.ended) this.tell('session-expired');
  }

  private async revalidate(accountId: string): Promise<void> {
    const answer = await this.gateway.me();
    if (this.marks.account?.id !== accountId) return;
    if (answer.kind === 'expired') return this.failed('session-expired');
    if (answer.kind === 'revoked') return this.failed('session-revoked');
    if (answer.kind !== 'signed-in') {
      if (this.copyMode) return;
      // «No disponible» es también la respuesta al límite de peticiones: por sí sola no pone la cuenta en
      // solo lectura.
      if (answer.kind === 'offline') this.startCopying('offline');
      else this.failed('unavailable');
      return;
    }
    // Mientras se preguntaba, las pantallas ya se han llenado con la copia: sigue hasta recargar.
    if (this.copyMode && answer.person.id === accountId) return this.backOnline(answer.person);
    await this.adopt(answer.person);
    // La sesión del navegador es de otra persona: no puede quedar nada de la anterior en memoria.
    if (answer.person.id !== accountId) this.navigator.open(HOME);
  }

  private async adopt(person: AccountPerson): Promise<void> {
    if (this.marks.account?.id !== person.id) this.tripIds = new Set();
    this.person = person;
    this.copyMode = false;
    this.marks = {
      entering: false,
      leaving: null,
      account: { id: person.id, ended: false, tripIds: [...this.tripIds] },
    };
    this.tell(null);
    await this.copy.open(person.id).catch(() => undefined);
    await this.save(this.marks);
    void this.lookForOthers(person.id);
  }

  /** Al volver a esta pestaña: otra pudo salir, dejar caducar la sesión o entrar con otra cuenta. */
  async recheck(): Promise<void> {
    const mine = this.marks.account;
    if (!mine) return;
    await this.saving;
    let stored: AccountMarks;
    try {
      stored = await this.store.read();
    } catch {
      return;
    }
    if (this.marks.account?.id !== mine.id) return;
    if (stored.account?.id !== mine.id) return this.navigator.open('/');
    if (stored.account.ended && !mine.ended) return this.failed('session-expired');
    // Volvió a entrar en otra pestaña con la misma cuenta.
    if (!stored.account.ended && mine.ended) return this.navigator.open(HOME);
    for (const id of stored.account.tripIds) this.tripIds.add(id);
  }

  // ------------------------------------------------------------ entrar, nombre y salir

  /** Va a la pantalla de acceso. Antes comprueba que la API responde y termina un cierre pendiente. */
  async enter(): Promise<void> {
    if (this.marks.leaving === 'traveler' && !(await this.finishLeaving())) return;
    const returnTo = this.navigator.returnTo();
    const answer = await this.gateway.me();
    if (answer.kind === 'offline' || answer.kind === 'unavailable') return this.tell(answer.kind);
    if (answer.kind === 'signed-in') {
      await this.adopt(answer.person);
      return this.navigator.open(returnTo);
    }
    // Sin la marca, al volver nadie preguntaría quién ha entrado.
    if (!(await this.save({ ...this.marks, entering: true, leaving: null }))) {
      return this.tell('unavailable');
    }
    this.navigator.enter(returnTo);
  }

  async rename(name: string): Promise<Result<AccountPerson, DomainError>> {
    let person = this.person;
    if (!person) {
      const answer = await this.gateway.me();
      if (answer.kind !== 'signed-in' || answer.person.id !== this.marks.account?.id) {
        return err(domainError('ACCOUNT_UNAVAILABLE', 'No se pudo leer tu cuenta.'));
      }
      person = answer.person;
    }
    const result = await this.gateway.rename(person, name);
    this.person = result.ok ? result.value : null;
    this.tell(this.notice);
    return result;
  }

  /**
   * Cierra la sesión de Traveler y va a cerrar la del proveedor. Sin conexión, el dispositivo ya se
   * comporta sin cuenta y el cierre se termina al volver a abrir la app.
   */
  async leave(): Promise<void> {
    const account = this.marks.account;
    this.forget();
    if (account) this.eraseCopy(account.id);
    await this.save({ entering: false, account: null, leaving: 'traveler' });
    const logoutUrl = await this.closeTraveler();
    if (logoutUrl) this.navigator.leave(logoutUrl);
    else this.navigator.open('/bienvenida');
  }

  private async finishLeaving(): Promise<boolean> {
    const closed = (await this.closeTraveler()) !== null;
    this.tell(closed ? 'provider-open' : 'sign-out-pending');
    return closed;
  }

  private async closeTraveler(): Promise<string | null> {
    const logoutUrl = await this.gateway.signOut();
    if (logoutUrl) await this.save({ ...this.marks, leaving: 'provider' });
    return logoutUrl;
  }

  // ------------------------------------------------------------

  private forget(): void {
    this.person = null;
    this.tripIds = new Set();
    this.copyMode = false;
  }

  /** Antes de guardar las marcas: si la app se cierra a medias, la próxima vez se vuelve a intentar. */
  private eraseCopy(accountId: string): void {
    this.saving = this.saving.then(() => this.copy.erase(accountId)).catch(() => undefined);
  }

  private tell(notice: AccountNotice | null): void {
    this.notice = notice;
    for (const listener of this.listeners) listener();
  }

  /** En orden: la última escritura es la que queda. Devuelve si se pudo guardar. */
  private save(marks: AccountMarks): Promise<boolean> {
    this.marks = marks;
    const saved = this.saving
      .then(() => this.store.write(marks))
      .then(
        () => true,
        () => false,
      );
    this.saving = saved.then(() => undefined);
    return saved;
  }
}

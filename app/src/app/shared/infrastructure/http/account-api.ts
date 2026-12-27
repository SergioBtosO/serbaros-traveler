import type { AccountCopy } from '@/shared/kernel/application/account-copy';
import type { AccountTrips } from '@/shared/kernel/application/account-trips';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { err, type Result } from '@/shared/kernel/domain/result';
import { accountError, type ErrorContext } from './account-errors';
import { ApiError } from './api-error';
import type {
  AnyOptions,
  ItemsOf,
  Method,
  ListPage,
  PathOf,
  ResultOf,
  Schemas,
  SendOptions,
  TravelerApi,
} from './traveler-api';

type Change = Exclude<Method, 'get'>;

/** Pasado este tiempo, repetir la misma alta ya es otra alta a propósito. */
const ATTEMPT_TTL_MS = 10 * 60_000;

/**
 * Una lectura vale para todas las pantallas durante este tiempo. El inicio lee varios datos de cada viaje
 * y la campana los vuelve a pedir en cada navegación: sin esto se agota el límite de la API (09, §1).
 */
const READ_TTL_MS = 60_000;

/**
 * Lo único que se guarda para leer sin conexión (TV2-022). Lista cerrada: una lectura nueva no entra sola,
 * y nunca los datos personales, los accesos, las invitaciones ni los archivos (`D-92`). `* `: lista paginada.
 */
export const COPIED_PARTS = [
  '/trips/{tripId}',
  '/trips/{tripId}/plan',
  '/trips/{tripId}/my-state',
  '/trips/{tripId}/booking-gate',
  '* /trips/{tripId}/booking-items',
  '* /trips/{tripId}/payments',
  '/trips/{tripId}/common-fund',
  '/trips/{tripId}/exchange-rates',
  '* /trips/{tripId}/agenda-entries',
  '* /trips/{tripId}/experiences',
  '* /trips/{tripId}/activity',
] as const;
const COPIED: ReadonlySet<string> = new Set(COPIED_PARTS);
/** Lo que no hace falta para enseñar un viaje en las listas. */
const DETAIL_PARTS: ReadonlySet<string> = new Set([
  '* /trips/{tripId}/agenda-entries',
  '* /trips/{tripId}/experiences',
  '* /trips/{tripId}/activity',
]);
const LIST_PARTS = COPIED_PARTS.filter((part) => !DETAIL_PARTS.has(part));
/** Las mismas partes, por su nombre en la lectura en bloque (TV2-024). */
const SNAPSHOT_PARTS: Readonly<Record<string, keyof Schemas['TripSnapshot']>> = {
  '/trips/{tripId}': 'trip',
  '/trips/{tripId}/plan': 'plan',
  '/trips/{tripId}/my-state': 'myState',
  '/trips/{tripId}/booking-gate': 'bookingGate',
  '* /trips/{tripId}/booking-items': 'bookingItems',
  '* /trips/{tripId}/payments': 'payments',
  '/trips/{tripId}/common-fund': 'commonFund',
  '/trips/{tripId}/exchange-rates': 'exchangeRates',
};
/** Máximo del contrato. */
const SNAPSHOT_TRIPS = 20;
/** No se guardan, pero que fallen también significa que la cuenta no se alcanza. */
const PROBES: ReadonlySet<string> = new Set(['* /trips', '/trips/{tripId}/balance']);
/**
 * Con copia, no se hace esperar a la persona los 40 s de una red que no responde. Se cuenta desde la última
 * respuesta, no por petición: al abrir salen decenas, y una red lenta pero viva no es estar sin conexión.
 */
const PATIENCE_MS = 8000;
/** Lo que ninguna pantalla ha leído se completa después, despacio: hay límite de peticiones (`D-135`). */
const FILL_AFTER_MS = 10_000;
const FILL_EVERY_MS = 1500;
const FILL_OLDER_THAN_MS = 12 * 60 * 60_000;
/** Tras el último cambio en un viaje, se deja su copia al día. */
const REFRESH_AFTER_MS = 5000;

const COPY_REASONS: Readonly<Record<string, 'offline' | 'unavailable'>> = {
  NETWORK_FAILED: 'offline',
  SERVICE_UNAVAILABLE: 'unavailable',
  RESPONSE_INVALID: 'unavailable',
};
/** 5 MB por una red móvil lenta. */
const UPLOAD_TIMEOUT_MS = 120_000;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface Reading {
  /** `null`: no es de un solo viaje. */
  readonly tripId: string | null;
  readonly result: Promise<unknown>;
  readonly at: number;
}

const tripIdOf = (options: AnyOptions): string | null => options.path?.['tripId'] ?? null;

interface Attempt {
  readonly options: AnyOptions;
  readonly ids: readonly string[];
  readonly at: number;
}

/**
 * Coordina las peticiones de los viajes de la cuenta:
 * - comparte un minuto las lecturas iguales; un cambio en el viaje, aunque falle, las descarta;
 * - pone en fila los cambios de un mismo viaje, para que cada uno salga con la versión del anterior;
 * - si un alta se queda sin respuesta, repetir la misma acción reutiliza su clave y sus ids. Así pulsar
 *   otra vez «Guardar» no crea un segundo gasto;
 * - guarda una copia de lo leído y, si no se llega al servidor, responde con ella (TV2-022).
 */
export class AccountApi {
  private readonly readings = new Map<string, Reading>();
  private readonly queues = new Map<string, Promise<unknown>>();
  private readonly attempts = new Map<string, Attempt>();
  private readonly refreshing = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly toFill = new Set<string>();
  private filling = false;
  /** Cuántos cambios se han enviado: una lectura que empezó antes de uno no se guarda. */
  private changes = 0;
  /** Última vez que el servidor respondió algo, aunque fuera un error. */
  private lastAnswer = 0;

  constructor(
    private readonly http: TravelerApi,
    private readonly accounts: AccountTrips,
    private readonly ids: IdGenerator,
    private readonly copy: AccountCopy,
  ) {}

  read<P extends PathOf<'get'> & string>(
    path: P,
    options: SendOptions<'get', P>,
  ): Promise<ResultOf<'get', P>> {
    return this.shared(path, options as AnyOptions, () =>
      this.http.raw('get', path, options as AnyOptions),
    ) as Promise<ResultOf<'get', P>>;
  }

  readAll<P extends PathOf<'get'> & string>(
    path: P,
    options: SendOptions<'get', P>,
  ): Promise<ItemsOf<P>> {
    return this.shared(`* ${path}`, options as AnyOptions, () =>
      this.http.rawAll(path, options as AnyOptions),
    ) as Promise<ItemsOf<P>>;
  }

  /**
   * Lee de una vez lo que las listas necesitan de cada viaje (TV2-024), y lo deja como si cada parte se
   * hubiera pedido suelta: quien la lea después no nota la diferencia, ni en los fallos ni en la copia. Solo
   * pide los viajes a los que les falta algo reciente. No espera: las lecturas siguientes se unen a esta.
   */
  readTogether(tripIds: readonly string[]): void {
    if (!this.accounts.signedIn() || this.copying()) return;
    const keyOf = (part: string, id: string) =>
      `${part} ${JSON.stringify({ path: { tripId: id } } satisfies AnyOptions)}`;
    const parts = Object.keys(SNAPSHOT_PARTS);
    const missing = tripIds.filter(
      (id) => !this.queues.has(id) && parts.some((part) => !this.fresh(keyOf(part, id))),
    );
    for (let i = 0; i < missing.length; i += SNAPSHOT_TRIPS) {
      const ids = missing.slice(i, i + SNAPSHOT_TRIPS);
      const snapshots = once(() => this.snapshots(ids));
      for (const tripId of ids) {
        const options: AnyOptions = { path: { tripId } };
        const alone = once(() => this.http.raw('get', '/trips/{tripId}', options));
        for (const part of parts) {
          void this.shared(part, options, async () => {
            const snapshot = (await snapshots()).get(tripId);
            return snapshot
              ? this.wholePart(part, options, snapshot[SNAPSHOT_PARTS[part]])
              : this.partAlone(part, options, alone);
          }).catch(() => undefined);
        }
      }
    }
  }

  private async snapshots(
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, Schemas['TripSnapshot']>> {
    try {
      const { items } = (await this.http.raw('get', '/trip-snapshots', {
        query: { ids: ids.join(',') },
      })) as Schemas['TripSnapshots'];
      return new Map(items.map((snapshot) => [snapshot.trip.id, snapshot]));
    } catch (cause) {
      // Una API anterior a esta lectura: se pide todo suelto, como antes.
      if (cause instanceof ApiError && cause.status === 404) return new Map();
      throw cause;
    }
  }

  /** De una lista larga solo viene la primera página: a medias daría totales falsos. */
  private async wholePart(part: string, options: AnyOptions, value: unknown): Promise<unknown> {
    return part.startsWith('* ')
      ? this.http.rawAll(part.slice(2), options, value as ListPage)
      : value;
  }

  /** Que un viaje no venga no significa que no exista: lo dice su propia lectura, y si falla, basta con ella. */
  private async partAlone(
    part: string,
    options: AnyOptions,
    trip: () => Promise<unknown>,
  ): Promise<unknown> {
    const value = await trip();
    if (part === '/trips/{tripId}') return value;
    return part.startsWith('* ')
      ? this.http.rawAll(part.slice(2), options)
      : this.http.raw('get', part, options);
  }

  change<M extends Change, P extends PathOf<M> & string>(
    method: M,
    path: P,
    options: SendOptions<M, P>,
  ): Promise<ResultOf<M, P>> {
    const tripId = tripIdOf(options as AnyOptions);
    const gone =
      (method === 'delete' && path === '/trips/{tripId}') || path === '/trips/{tripId}/leave';
    return this.write(
      tripId,
      () => this.http.raw(method, path, options as AnyOptions),
      gone,
    ) as Promise<ResultOf<M, P>>;
  }

  /**
   * Alta con `Idempotency-Key`. `build` recibe tantos ids nuevos como diga `ids`. Repetir la misma alta
   * tras quedarse sin respuesta envía **la petición original**, aunque la pantalla se haya recargado y ya
   * vea otra versión u otra revisión del balance: si el servidor la guardó, no se guarda dos veces.
   */
  async create<P extends PathOf<'post'> & string>(
    path: P,
    ids: number,
    build: (ids: readonly string[]) => Omit<SendOptions<'post', P>, 'key'>,
    timeoutMs?: number,
  ): Promise<{ readonly data: ResultOf<'post', P>; readonly ids: readonly string[] }> {
    const placeholders = Array.from({ length: ids }, (_, i) => `#${i}`);
    // Lo que solo dice qué se estaba viendo no distingue un alta de otra, ni el id de un recibo reenviado.
    const signature = `${path} ${JSON.stringify(build(placeholders), (name, value) =>
      name === 'version' || name === 'balanceRevision' || name === 'receiptFileId'
        ? undefined
        : value,
    )}`;
    const pending = this.attempts.get(signature);
    const alive = pending && Date.now() - pending.at < ATTEMPT_TTL_MS ? pending : null;
    const attempt = alive ?? this.newAttempt(ids, build as (ids: readonly string[]) => AnyOptions);
    const options = timeoutMs ? { ...attempt.options, timeoutMs } : attempt.options;
    try {
      const data = (await this.write(tripIdOf(attempt.options), () =>
        this.http.raw('post', path, options),
      )) as ResultOf<'post', P>;
      this.attempts.delete(signature);
      return { data, ids: attempt.ids };
    } catch (cause) {
      // `alive`: un envío anterior se quedó sin respuesta, y un límite o una sesión caducada no la dan.
      const unknown =
        cause instanceof ApiError && (cause.isAmbiguous || (alive !== null && cause.isUnprocessed));
      if (unknown) this.attempts.set(signature, attempt);
      else this.attempts.delete(signature);
      throw cause;
    }
  }

  /**
   * Subida única de un viaje (TV2-023). Recibe el cuerpo ya escrito: repetirla tiene que enviar los mismos
   * bytes con la misma clave.
   */
  importTrip(upload: {
    readonly key: string;
    readonly text: string;
    readonly digest: string;
  }): Promise<ResultOf<'post', '/trip-imports'>> {
    const options = { ...upload, timeoutMs: UPLOAD_TIMEOUT_MS };
    return this.write(null, () => this.http.raw('post', '/trip-imports', options)) as Promise<
      ResultOf<'post', '/trip-imports'>
    >;
  }

  /**
   * Trámite con un archivo (TV2-027): no cambia el viaje, así que no descarta lo leído, y no se comparte: una
   * dirección de descarga dura menos que una lectura compartida.
   */
  exchange<M extends 'get' | 'post', P extends PathOf<M> & string>(
    method: M,
    path: P,
    options: SendOptions<M, P>,
  ): Promise<ResultOf<M, P>> {
    return this.watched(tripIdOf(options as AnyOptions), () =>
      this.http.raw(method, path, options as AnyOptions),
    ) as Promise<ResultOf<M, P>>;
  }

  /** Ejecuta un comando sobre un viaje detrás de los anteriores y traduce los fallos de la API. */
  async command<T>(
    tripId: string,
    context: ErrorContext,
    work: () => Promise<Result<T, DomainError>>,
  ): Promise<Result<T, DomainError>> {
    const previous = this.queues.get(tripId) ?? Promise.resolve();
    const current = previous.then(() => translated(context, work));
    const settled = current.catch(() => undefined);
    this.queues.set(tripId, settled);
    try {
      return await current;
    } finally {
      if (this.queues.get(tripId) === settled) this.queues.delete(tripId);
    }
  }

  /** Lee cuando han terminado los cambios en curso del viaje. No se usa dentro de un comando. */
  async query<T>(tripId: string, work: () => Promise<T>): Promise<T> {
    while (this.queues.has(tripId)) await this.queues.get(tripId);
    return work();
  }

  /** Lo que se lea del viaje desde ahora no aprovecha ninguna lectura anterior, ni en marcha. */
  readAfresh(tripId: string): void {
    this.discard(tripId);
  }

  // ------------------------------------------------------------ copia sin conexión

  copying(): boolean {
    return this.accounts.copying();
  }

  async copiedTripIds(): Promise<readonly string[]> {
    const account = this.accounts.account();
    return account ? this.copy.tripIds(account).catch(() => []) : [];
  }

  /**
   * Los que se pueden enseñar en una lista. A uno copiado a medias le faltarían importes, y dar un total
   * falso o dejar sin lista a los demás es peor que no enseñarlo.
   */
  async listableCopies(): Promise<readonly string[]> {
    const account = this.accounts.account();
    if (!account) return [];
    const ids = await this.copiedTripIds();
    const missing = await Promise.all(
      ids.map((id) => this.copy.outdated(account, id, LIST_PARTS, 1).catch(() => LIST_PARTS)),
    );
    return ids.filter((_, i) => missing[i].length === 0);
  }

  /**
   * El servidor acaba de decir qué viajes hay. Completa en segundo plano la copia de cada uno, y pregunta
   * por los copiados que ya no están: solo se borran si responde `TRIP_NOT_FOUND`.
   */
  keepCopies(tripIds: readonly string[]): void {
    for (const id of tripIds) this.toFill.add(id);
    if (this.filling) return;
    this.filling = true;
    void wait(FILL_AFTER_MS)
      .then(() => this.fill(tripIds))
      .catch(() => undefined)
      .finally(() => (this.filling = false));
  }

  private async fill(listed: readonly string[]): Promise<void> {
    for (const id of await this.copiedTripIds()) {
      if (!listed.includes(id)) await this.refreshPart(id, '/trips/{tripId}');
    }
    for (const id of this.toFill) {
      this.toFill.delete(id);
      const account = this.accounts.account();
      if (!account || this.copying()) return;
      const since = Date.now() - FILL_OLDER_THAN_MS;
      for (const part of await this.copy.outdated(account, id, COPIED_PARTS, since)) {
        // Al primer fallo se deja para otra vez: puede ser el límite de peticiones.
        if (this.copying() || !(await this.refreshPart(id, part))) return;
        await wait(FILL_EVERY_MS);
      }
    }
  }

  /** Las pantallas ya han vuelto a leer casi todo: esas lecturas se comparten y no se repiten. */
  private refreshSoon(tripId: string): void {
    clearTimeout(this.refreshing.get(tripId));
    this.refreshing.set(
      tripId,
      setTimeout(() => {
        this.refreshing.delete(tripId);
        if (!this.accounts.signedIn() || this.copying()) return;
        for (const part of COPIED_PARTS) void this.refreshPart(tripId, part);
      }, REFRESH_AFTER_MS),
    );
  }

  private forgetCopy(account: string, tripId: string): void {
    clearTimeout(this.refreshing.get(tripId));
    this.refreshing.delete(tripId);
    void this.copy.forgetTrip(account, tripId).catch(() => undefined);
    this.accounts.forgotten(tripId);
  }

  /** En segundo plano y sin avisar: que falle no cambia nada de lo que ve la persona. */
  private async refreshPart(tripId: string, part: string): Promise<boolean> {
    const account = this.accounts.account();
    if (!account || !this.accounts.signedIn()) return false;
    const options: AnyOptions = { path: { tripId } };
    if (this.fresh(`${part} ${JSON.stringify(options)}`)) return true;
    const changes = this.changes;
    try {
      const value = part.startsWith('* ')
        ? await this.http.rawAll(part.slice(2), options)
        : await this.http.raw('get', part, options);
      if (changes === this.changes) await this.copy.save(account, tripId, part, value);
      return true;
    } catch (cause) {
      if (cause instanceof ApiError) {
        if (cause.code === 'TRIP_NOT_FOUND') this.forgetCopy(account, tripId);
        if (cause.status === 401) this.report(cause);
      }
      return false;
    }
  }

  private fresh(key: string): Reading | null {
    const known = this.readings.get(key);
    return known && Date.now() - known.at < READ_TTL_MS ? known : null;
  }

  private async fromCopy(
    path: string,
    options: AnyOptions,
    cause: ApiError,
    reason: 'offline' | 'unavailable',
  ): Promise<unknown> {
    const account = this.accounts.account();
    const tripId = tripIdOf(options);
    const answer =
      account && tripId && COPIED.has(path)
        ? await this.copy.read(account, tripId, path).catch(() => null)
        : null;
    if (answer?.kind === 'blocked') this.accounts.startCopying('copy-blocked');
    else if (!this.copying()) this.accounts.startCopying(reason);
    if (answer?.kind === 'found') return answer.value;
    throw cause;
  }

  private async hasCopy(path: string, options: AnyOptions): Promise<boolean> {
    const account = this.accounts.account();
    const tripId = tripIdOf(options);
    if (!account) return false;
    if (!tripId || !COPIED.has(path)) return (await this.copiedTripIds()).length > 0;
    const answer = await this.copy.read(account, tripId, path).catch(() => null);
    return answer?.kind === 'found';
  }

  /** Falla antes de tiempo si la red no responde y hay copia. */
  private impatient<T>(live: Promise<T>, path: string, options: AnyOptions): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout>;
      const giveUpAfter = (ms: number) => {
        timer = setTimeout(() => {
          const left = this.lastAnswer + PATIENCE_MS - Date.now();
          if (left > 0) return giveUpAfter(left);
          void this.hasCopy(path, options).then((copied) => {
            if (copied) reject(new ApiError('NETWORK_FAILED', 0));
          });
        }, ms);
      };
      giveUpAfter(PATIENCE_MS);
      live.then(resolve, reject).finally(() => clearTimeout(timer));
    });
  }

  // ------------------------------------------------------------

  private newAttempt(count: number, build: (ids: readonly string[]) => AnyOptions): Attempt {
    const key = this.ids.next();
    const ids = Array.from({ length: count }, () => this.ids.next());
    return { ids, options: { ...build(ids), key }, at: Date.now() };
  }

  private async shared<T>(path: string, options: AnyOptions, work: () => Promise<T>): Promise<T> {
    const tripId = tripIdOf(options);
    if (this.accounts.signedIn() && this.copying()) {
      const cause = new ApiError('NETWORK_FAILED', 0);
      return this.fromCopy(path, options, cause, 'offline') as Promise<T>;
    }
    // Los datos personales se piden siempre: el servidor anota quién los ve. Los accesos, también: los
    // cambia otra persona y traen un correo que deja de poder verse.
    if (/\/(?:personal-data|memberships|invitations)$/.test(path)) {
      return this.watched(tripId, work);
    }
    const key = `${path} ${JSON.stringify(options)}`;
    const known = this.accounts.signedIn() ? this.fresh(key) : null;
    if (known) return known.result as Promise<T>;
    const account = this.accounts.account();
    const copied = COPIED.has(path);
    let fell = false;
    const live = this.watched(tripId, work, copied || PROBES.has(path));
    const result =
      copied || PROBES.has(path)
        ? this.impatient(live, path, options).catch((cause: unknown) => {
            // La copia no se comparte como si fuera una lectura reciente.
            fell = true;
            if (this.readings.get(key) === reading) this.readings.delete(key);
            const reason = cause instanceof ApiError && COPY_REASONS[cause.code];
            if (!reason) throw cause;
            return this.fromCopy(path, options, cause as ApiError, reason) as Promise<T>;
          })
        : live;
    const reading: Reading = { tripId, result, at: Date.now() };
    this.readings.set(key, reading);
    try {
      const value = await result;
      // Si entre medias hubo un cambio, esta respuesta es anterior a él.
      if (copied && !fell && account && tripId && this.readings.get(key) === reading) {
        void this.copy.save(account, tripId, path, value).catch(() => undefined);
      }
      return value;
    } catch (cause) {
      if (this.readings.get(key) === reading) this.readings.delete(key);
      throw cause;
    }
  }

  /** Una lectura pedida después de un cambio no puede aprovechar otra que empezó antes. */
  private async write<T>(tripId: string | null, work: () => Promise<T>, gone = false): Promise<T> {
    const account = this.accounts.account();
    this.discard(tripId);
    try {
      const value = await this.watched(tripId, work);
      if (this.copying()) this.accounts.recovered();
      if (tripId && gone && account) this.forgetCopy(account, tripId);
      else if (tripId) this.refreshSoon(tripId);
      return value;
    } finally {
      this.discard(tripId);
    }
  }

  /** Olvida lo leído de un viaje y las listas. Sin viaje, todo. */
  private discard(tripId: string | null): void {
    this.changes++;
    for (const [key, reading] of this.readings) {
      if (!tripId || !reading.tripId || reading.tripId === tripId) this.readings.delete(key);
    }
  }

  /** `fallsBack`: si no se llega al servidor, quien llama lo resuelve con la copia. */
  private async watched<T>(
    tripId: string | null,
    work: () => Promise<T>,
    fallsBack = false,
  ): Promise<T> {
    // Nunca debería llegar aquí sin sesión; si pasa, no sale nada del dispositivo.
    if (!this.accounts.signedIn()) throw new ApiError('SESSION_EXPIRED', 401);
    const account = this.accounts.account();
    try {
      const value = await work();
      this.lastAnswer = Date.now();
      if (account) void this.copy.contacted(account).catch(() => undefined);
      return value;
    } catch (cause) {
      if (cause instanceof ApiError) {
        if (cause.status > 0) this.lastAnswer = Date.now();
        if (cause.code === 'TRIP_NOT_FOUND' && tripId && account) this.forgetCopy(account, tripId);
        if (!fallsBack || !COPY_REASONS[cause.code]) this.report(cause);
      }
      throw cause;
    }
  }

  private report(error: ApiError): void {
    if (error.code === 'NETWORK_FAILED') this.accounts.failed('offline');
    else if (error.code === 'SESSION_EXPIRED') this.accounts.failed('session-expired');
    else if (error.code === 'SESSION_REVOKED') this.accounts.failed('session-revoked');
    // Al inicio, el límite de peticiones dejaría la lista sin los viajes de la cuenta y sin decir por qué.
    else if (
      error.code === 'RATE_LIMITED' ||
      error.code === 'SERVICE_UNAVAILABLE' ||
      error.code === 'RESPONSE_INVALID'
    ) {
      this.accounts.failed('unavailable');
    }
  }
}

function once<T>(work: () => Promise<T>): () => Promise<T> {
  let result: Promise<T> | null = null;
  return () => (result ??= work());
}

async function translated<T>(
  context: ErrorContext,
  work: () => Promise<Result<T, DomainError>>,
): Promise<Result<T, DomainError>> {
  try {
    return await work();
  } catch (cause) {
    if (cause instanceof ApiError) return err(accountError(cause, context));
    throw cause;
  }
}

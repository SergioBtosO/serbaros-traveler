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
  PathOf,
  ResultOf,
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
 *   otra vez «Guardar» no crea un segundo gasto.
 */
export class AccountApi {
  private readonly readings = new Map<string, Reading>();
  private readonly queues = new Map<string, Promise<unknown>>();
  private readonly attempts = new Map<string, Attempt>();

  constructor(
    private readonly http: TravelerApi,
    private readonly accounts: AccountTrips,
    private readonly ids: IdGenerator,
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

  change<M extends Change, P extends PathOf<M> & string>(
    method: M,
    path: P,
    options: SendOptions<M, P>,
  ): Promise<ResultOf<M, P>> {
    return this.write(tripIdOf(options as AnyOptions), () =>
      this.http.raw(method, path, options as AnyOptions),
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
  ): Promise<{ readonly data: ResultOf<'post', P>; readonly ids: readonly string[] }> {
    const placeholders = Array.from({ length: ids }, (_, i) => `#${i}`);
    // Lo que solo dice qué se estaba viendo no distingue un alta de otra.
    const signature = `${path} ${JSON.stringify(build(placeholders), (name, value) =>
      name === 'version' || name === 'balanceRevision' ? undefined : value,
    )}`;
    const pending = this.attempts.get(signature);
    const alive = pending && Date.now() - pending.at < ATTEMPT_TTL_MS ? pending : null;
    const attempt = alive ?? this.newAttempt(ids, build as (ids: readonly string[]) => AnyOptions);
    try {
      const data = (await this.write(tripIdOf(attempt.options), () =>
        this.http.raw('post', path, attempt.options),
      )) as ResultOf<'post', P>;
      this.attempts.delete(signature);
      return { data, ids: attempt.ids };
    } catch (cause) {
      if (cause instanceof ApiError && cause.isAmbiguous) this.attempts.set(signature, attempt);
      else this.attempts.delete(signature);
      throw cause;
    }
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

  private newAttempt(count: number, build: (ids: readonly string[]) => AnyOptions): Attempt {
    const key = this.ids.next();
    const ids = Array.from({ length: count }, () => this.ids.next());
    return { ids, options: { ...build(ids), key }, at: Date.now() };
  }

  private async shared<T>(path: string, options: AnyOptions, work: () => Promise<T>): Promise<T> {
    // Los datos personales se piden siempre: el servidor anota quién los ve. Los accesos, también: los
    // cambia otra persona y traen un correo que deja de poder verse.
    if (/\/(?:personal-data|memberships|invitations)$/.test(path)) return this.watched(work);
    const key = `${path} ${JSON.stringify(options)}`;
    const known = this.readings.get(key);
    if (known && this.accounts.signedIn() && Date.now() - known.at < READ_TTL_MS)
      return known.result as Promise<T>;
    const result = this.watched(work);
    const reading: Reading = { tripId: tripIdOf(options), result, at: Date.now() };
    this.readings.set(key, reading);
    try {
      return await result;
    } catch (cause) {
      if (this.readings.get(key) === reading) this.readings.delete(key);
      throw cause;
    }
  }

  /** Una lectura pedida después de un cambio no puede aprovechar otra que empezó antes. */
  private async write<T>(tripId: string | null, work: () => Promise<T>): Promise<T> {
    this.discard(tripId);
    try {
      return await this.watched(work);
    } finally {
      this.discard(tripId);
    }
  }

  /** Olvida lo leído de un viaje y las listas. Sin viaje, todo. */
  private discard(tripId: string | null): void {
    for (const [key, reading] of this.readings) {
      if (!tripId || !reading.tripId || reading.tripId === tripId) this.readings.delete(key);
    }
  }

  private async watched<T>(work: () => Promise<T>): Promise<T> {
    // Nunca debería llegar aquí sin sesión; si pasa, no sale nada del dispositivo.
    if (!this.accounts.signedIn()) throw new ApiError('SESSION_EXPIRED', 401);
    try {
      return await work();
    } catch (cause) {
      if (cause instanceof ApiError) this.report(cause);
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

import { ApiError, readProblem } from './api-error';
import type { components, paths } from './traveler-v1';

/** Cuerpos y respuestas del contrato. Se genera de `api/openapi/traveler-v1.yaml`; no se edita. */
export type Schemas = components['schemas'];

export type Method = 'get' | 'put' | 'post' | 'patch' | 'delete';
type V1<K> = K extends `/api/v1${infer S}` ? S : never;
type Operation<M extends Method, P extends string> = `/api/v1${P}` extends keyof paths
  ? NonNullable<paths[`/api/v1${P}`][M]>
  : never;

/** Rutas del contrato que admiten el método, sin `/api/v1`. */
export type PathOf<M extends Method> = {
  [K in keyof paths]: NonNullable<paths[K][M]> extends never ? never : V1<K>;
}[keyof paths];

type Json<T> = T extends { readonly content: { readonly 'application/json': infer B } } ? B : void;
type ParamsOf<O> = O extends { readonly parameters: { readonly path: infer X } } ? X : null;
type BodyOf<O> = O extends { readonly requestBody: infer B } ? Json<B> : null;
type HeadersOf<O> = O extends { readonly parameters: { readonly header: infer X } } ? X : object;
export type ResultOf<M extends Method, P extends string> =
  Operation<M, P> extends { readonly responses: infer R }
    ? R extends { readonly 200: infer X }
      ? Json<X>
      : R extends { readonly 201: infer X }
        ? Json<X>
        : void
    : never;

type When<Condition, T> = Condition extends true ? T : unknown;
type Has<O, H extends string> = H extends keyof HeadersOf<O> ? true : false;

/** Elementos de una lista paginada. */
export type ItemsOf<P extends string> =
  ResultOf<'get', P> extends { readonly items: infer I } ? I : never;

/** Lo que pide cada operación: si el contrato exige versión o clave, no compila sin ellas. */
export type SendOptions<M extends Method, P extends string, O = Operation<M, P>> = When<
  ParamsOf<O> extends null ? false : true,
  { readonly path: ParamsOf<O> }
> &
  When<BodyOf<O> extends null ? false : true, { readonly body: BodyOf<O> }> &
  When<
    Has<O, 'If-Match'>,
    { readonly version: 'If-None-Match' extends keyof HeadersOf<O> ? number | null : number }
  > &
  When<Has<O, 'Idempotency-Key'>, { readonly key: string }>;

export interface AnyOptions {
  readonly path?: Readonly<Record<string, string>>;
  readonly query?: Readonly<Record<string, string | number>>;
  readonly body?: unknown;
  readonly version?: number | null;
  readonly key?: string;
  /** Cuerpo ya en JSON, en vez de `body`: los bytes a los que corresponde `digest`. */
  readonly text?: string;
  /** `Content-Digest` (RFC 9530). */
  readonly digest?: string;
  readonly timeoutMs?: number;
}

export interface ListPage {
  readonly items: readonly unknown[];
  readonly nextCursor: string | null;
}

export const TRAVELER_CLIENT = 'web/1.0.0';
const TIMEOUT_MS = 20_000;

/**
 * Cliente HTTP tipado de la API (09, §1). Solo sabe de peticiones: cabeceras, errores y reintentos.
 * Reintenta **una vez**, y solo si falla la red, lo que se puede repetir sin riesgo: lecturas y altas con
 * su misma `Idempotency-Key`. El resto de cambios no se repite: no se sabe si se guardó.
 */
export class TravelerApi {
  constructor(
    private readonly fetchFn: typeof fetch = (input, init) => fetch(input, init),
    private readonly baseUrl = '',
  ) {}

  send<M extends Method, P extends PathOf<M> & string>(
    method: M,
    path: P,
    options: SendOptions<M, P>,
  ): Promise<ResultOf<M, P>> {
    return this.raw(method, path, options as AnyOptions) as Promise<ResultOf<M, P>>;
  }

  /** Lee todas las páginas de una lista. `first`: la primera, si ya se tiene. */
  async rawAll(path: string, options: AnyOptions, first?: ListPage): Promise<readonly unknown[]> {
    const items: unknown[] = [...(first?.items ?? [])];
    let cursor: string | null = first?.nextCursor ?? null;
    if (first && !cursor) return items;
    do {
      const query: Record<string, string | number> = { limit: 200, ...(cursor ? { cursor } : {}) };
      const page = (await this.raw('get', path, { ...options, query })) as ListPage;
      items.push(...page.items);
      if (page.nextCursor === cursor) break;
      cursor = page.nextCursor;
    } while (cursor);
    return items;
  }

  /** Cierra la sesión de Traveler (07, §4). Está fuera de `/api/v1` y se puede repetir. */
  signOut(): Promise<Schemas['LogoutResponse']> {
    return this.request('post', '/api/auth/logout', {}) as Promise<Schemas['LogoutResponse']>;
  }

  /** Sin tipos: solo para `AccountApi`, que ya los comprueba en su firma. */
  raw(method: Method, template: string, options: AnyOptions): Promise<unknown> {
    return this.request(method, '/api/v1' + resolvePath(template, options), options);
  }

  private async request(method: Method, path: string, options: AnyOptions): Promise<unknown> {
    const url = this.baseUrl + path;
    const body = options.text ?? (options.body === undefined ? null : JSON.stringify(options.body));
    const timeout = options.timeoutMs ?? TIMEOUT_MS;
    const init: RequestInit = {
      method: method.toUpperCase(),
      headers: headersOf(method, options),
      credentials: 'same-origin',
      cache: 'no-store',
      ...(body === null ? {} : { body }),
    };
    let response: Response;
    let lost = false;
    try {
      response = await this.once(url, init, timeout);
    } catch (cause) {
      if (method !== 'get' && !options.key) throw cause;
      lost = true;
      response = await this.once(url, init, timeout);
    }
    if (!response.ok) {
      const problem = await readProblem(response);
      throw lost ? problem.afterLostAnswer() : problem;
    }
    if (response.status === 204) return undefined;
    // El proxy puede responder 200 con el index.html de la app: eso no son datos.
    if (!(response.headers.get('Content-Type') ?? '').includes('application/json')) {
      throw new ApiError('RESPONSE_INVALID', 0);
    }
    try {
      return await response.json();
    } catch {
      throw new ApiError('RESPONSE_INVALID', 0);
    }
  }

  private async once(url: string, init: RequestInit, timeout: number): Promise<Response> {
    try {
      return await this.fetchFn(url, { ...init, signal: AbortSignal.timeout(timeout) });
    } catch {
      throw new ApiError('NETWORK_FAILED', 0);
    }
  }
}

function resolvePath(template: string, { path = {}, query }: AnyOptions): string {
  const resolved = template.replace(/\{(\w+)\}/g, (_, name: string) =>
    encodeURIComponent(path[name] ?? ''),
  );
  if (!query) return resolved;
  const params = new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)]));
  return `${resolved}?${params}`;
}

function headersOf(method: Method, options: AnyOptions): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json, application/problem+json' };
  if (method !== 'get') headers['X-Traveler-Client'] = TRAVELER_CLIENT;
  if (options.body !== undefined || options.text !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.digest) headers['Content-Digest'] = options.digest;
  if (options.key) headers['Idempotency-Key'] = options.key;
  // `null`: nadie lo ha guardado todavía, y la primera escritura exige que siga siendo así.
  if (options.version === null) headers['If-None-Match'] = '*';
  else if (options.version !== undefined) headers['If-Match'] = `"${options.version}"`;
  return headers;
}

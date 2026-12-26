import type { components } from './traveler-v1';

type Conflict = components['schemas']['ConflictProblem'];

/** Fallos sin respuesta válida del servidor: no se sabe si el cambio se guardó. */
export type LocalFailure = 'NETWORK_FAILED' | 'RESPONSE_INVALID';

/** Error de la API. Se decide por `code` (09, §2). No lleva valores enviados ni cabeceras. */
export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(
    readonly code: string,
    readonly status: number,
    readonly details: {
      readonly title?: string;
      readonly correlationId?: string;
      readonly retryAfterSeconds?: number;
      readonly aggregate?: Conflict['aggregate'];
      readonly currentBalanceRevision?: string;
      /** El mismo envío ya se había quedado antes sin respuesta. */
      readonly afterLostAnswer?: boolean;
    } = {},
  ) {
    super(code);
  }

  /** El servidor pudo guardar el cambio aunque no llegara la respuesta. */
  get isAmbiguous(): boolean {
    return (
      this.status === 0 ||
      this.status >= 500 ||
      (this.details.afterLostAnswer === true && this.isUnprocessed)
    );
  }

  /**
   * Se rechazó antes de mirar la clave de idempotencia (09, §1: origen, sesión, límite y permiso van
   * delante). No dice nada de un envío anterior con esa clave: pudo guardarse.
   */
  get isUnprocessed(): boolean {
    return (
      [401, 403, 429].includes(this.status) ||
      this.code === 'TRIP_NOT_FOUND' ||
      this.code === 'RESPONSE_INVALID'
    );
  }

  /** El mismo error, sabiendo que un envío igual ya se había quedado sin respuesta. */
  afterLostAnswer(): ApiError {
    return new ApiError(this.code, this.status, { ...this.details, afterLostAnswer: true });
  }
}

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value ? value : undefined;

/** Lee un `application/problem+json`. Lo que no lo sea (una página del proxy) queda como fallo local. */
export async function readProblem(response: Response): Promise<ApiError> {
  const retryAfter = Number(response.headers.get('Retry-After') ?? NaN);
  const retry = Number.isFinite(retryAfter) ? { retryAfterSeconds: retryAfter } : {};
  let body: Partial<Conflict> | null = null;
  try {
    body = (await response.json()) as Partial<Conflict> | null;
  } catch {
    // Sin JSON.
  }
  const code = text(body?.code);
  if (!body || !code) {
    const fallback = response.status === 429 ? 'RATE_LIMITED' : 'SERVICE_UNAVAILABLE';
    return new ApiError(
      response.status === 429 || response.status >= 500 ? fallback : 'RESPONSE_INVALID',
      response.status,
      retry,
    );
  }
  return new ApiError(code, response.status, {
    title: text(body.title),
    correlationId: text(body.correlationId),
    aggregate: body.aggregate,
    currentBalanceRevision: text(body.currentBalanceRevision),
    ...retry,
  });
}

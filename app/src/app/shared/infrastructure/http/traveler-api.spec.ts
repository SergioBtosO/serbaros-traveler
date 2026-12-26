import { ApiError } from './api-error';
import { TravelerApi } from './traveler-api';

const json = (body: unknown, status = 200, type = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } });
const problem = (status: number, code: string, extra: object = {}, headers = {}) =>
  new Response(JSON.stringify({ code, title: 'Título', status, correlationId: 'c-1', ...extra }), {
    status,
    headers: { 'Content-Type': 'application/problem+json', ...headers },
  });

function setup(...answers: (Response | 'sin red')[]) {
  const calls: { url: string; init: RequestInit; headers: Record<string, string> }[] = [];
  const api = new TravelerApi(async (url, init = {}) => {
    calls.push({ url: String(url), init, headers: init.headers as Record<string, string> });
    const answer = answers.shift();
    if (!answer || answer === 'sin red') throw new TypeError('Failed to fetch');
    return answer;
  });
  return { api, calls };
}
const failure = (work: Promise<unknown>) =>
  work.then(
    () => {
      throw new Error('Tenía que fallar');
    },
    (cause: unknown) => cause as ApiError,
  );
const path = { tripId: 'a/b' };

describe('TravelerApi (TV2-011)', () => {
  it('escribe con la versión, el cliente y la ruta escapada', async () => {
    const { api, calls } = setup(json({ ok: true }));
    await api.send('put', '/trips/{tripId}/budget-goal', {
      path,
      version: 3,
      body: { goal: null },
    });
    expect(calls[0].url).toBe('/api/v1/trips/a%2Fb/budget-goal');
    expect(calls[0].init).toMatchObject({
      method: 'PUT',
      body: '{"goal":null}',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    expect(calls[0].headers).toMatchObject({ 'If-Match': '"3"', 'X-Traveler-Client': 'web/1.0.0' });
    expect(calls[0].headers).not.toHaveProperty('If-None-Match');
  });

  it('la primera escritura de algo que no existe exige que siga sin existir', async () => {
    const { api, calls } = setup(json({}));
    await api.send('put', '/trips/{tripId}/common-fund/closed', {
      path,
      version: null,
      body: { closed: true },
    });
    expect(calls[0].headers['If-None-Match']).toBe('*');
    expect(calls[0].headers).not.toHaveProperty('If-Match');
  });

  it('una lectura no lleva cabeceras de escritura y se repite una vez si falla la red', async () => {
    const { api, calls } = setup('sin red', json({ id: 'x' }));
    expect(await api.send('get', '/me', {})).toEqual({ id: 'x' });
    expect(calls).toHaveLength(2);
    expect(calls[0].headers).not.toHaveProperty('X-Traveler-Client');
  });

  it('un cambio sin clave no se repite: no se sabe si se guardó', async () => {
    const { api, calls } = setup('sin red', json({}));
    const error = await failure(api.send('delete', '/trips/{tripId}', { path, version: 1 }));
    expect(error).toMatchObject({ code: 'NETWORK_FAILED', isAmbiguous: true });
    expect(calls).toHaveLength(1);
  });

  it('un alta se repite con la misma clave y el mismo cuerpo', async () => {
    const { api, calls } = setup('sin red', json({}, 201));
    const body = { id: 'e', entry: {} } as never;
    await api.send('post', '/trips/{tripId}/agenda-entries', { path, key: 'k', body });
    expect(calls.map((c) => [c.headers['Idempotency-Key'], c.init.body])).toEqual([
      ['k', '{"id":"e","entry":{}}'],
      ['k', '{"id":"e","entry":{}}'],
    ]);
  });

  it('si el reintento ni siquiera se procesa, sigue sin saberse si el primero llegó', async () => {
    const body = { id: 'e', entry: {} } as never;
    const add = (...answers: (Response | 'sin red')[]) =>
      failure(
        setup(...answers).api.send('post', '/trips/{tripId}/agenda-entries', {
          path,
          key: 'k',
          body,
        }),
      );
    for (const [status, code] of [
      [429, 'RATE_LIMITED'],
      [401, 'SESSION_EXPIRED'],
      [403, 'CSRF_REJECTED'],
      [404, 'TRIP_NOT_FOUND'],
    ] as const) {
      expect(await add('sin red', problem(status, code))).toMatchObject({
        code,
        isAmbiguous: true,
      });
      // A la primera sí es una respuesta: no se ha guardado nada.
      expect(await add(problem(status, code))).toMatchObject({ code, isAmbiguous: false });
    }
    const page = () => new Response('<html>', { status: 403 });
    expect(await add('sin red', page())).toMatchObject({ isAmbiguous: true });
    expect(await add('sin red', problem(422, 'REFERENCE_INVALID'))).toMatchObject({
      isAmbiguous: false,
    });
  });

  it('un 204 no trae cuerpo', async () => {
    const { api } = setup(new Response(null, { status: 204 }));
    expect(await api.send('delete', '/trips/{tripId}', { path, version: 1 })).toBeUndefined();
  });

  it('un index.html con 200 no son datos', async () => {
    const { api } = setup(json('<html>', 200, 'text/html'));
    expect(await failure(api.send('get', '/me', {}))).toMatchObject({ code: 'RESPONSE_INVALID' });
  });

  it('lee el problema: código, conflicto y espera', async () => {
    const aggregate = { type: 'Trip', id: 't', currentVersion: 4 };
    const { api } = setup(
      problem(409, 'VERSION_CONFLICT', { aggregate }),
      problem(429, 'RATE_LIMITED', {}, { 'Retry-After': '7' }),
      new Response('<html>502</html>', { status: 502 }),
    );
    const read = () => failure(api.send('get', '/me', {}));
    expect(await read()).toMatchObject({
      code: 'VERSION_CONFLICT',
      status: 409,
      isAmbiguous: false,
      details: { aggregate, correlationId: 'c-1' },
    });
    expect(await read()).toMatchObject({ details: { retryAfterSeconds: 7 } });
    expect(await read()).toMatchObject({ code: 'SERVICE_UNAVAILABLE', isAmbiguous: true });
  });

  it('recorre todas las páginas', async () => {
    const { api, calls } = setup(
      json({ items: [1, 2], nextCursor: 'sig' }),
      json({ items: [3], nextCursor: null }),
    );
    expect(await api.rawAll('/trips', {})).toEqual([1, 2, 3]);
    expect(calls.map((c) => c.url)).toEqual([
      '/api/v1/trips?limit=200',
      '/api/v1/trips?limit=200&cursor=sig',
    ]);
  });
});

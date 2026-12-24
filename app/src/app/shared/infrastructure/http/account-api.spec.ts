import { AccountTrips, type AccountProblem } from '@/shared/kernel/application/account-trips';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { domainError } from '@/shared/kernel/domain/domain-error';
import { ok } from '@/shared/kernel/domain/result';
import { AccountApi } from './account-api';
import { accountError } from './account-errors';
import { ApiError } from './api-error';
import { LastSeen } from './last-seen';
import { TravelerApi } from './traveler-api';

class Signed extends AccountTrips {
  signed = true;
  readonly problems: AccountProblem[] = [];
  signedIn = () => this.signed;
  has = () => true;
  listed = () => undefined;
  failed = (problem: AccountProblem) => void this.problems.push(problem);
}
class Ids extends IdGenerator {
  private n = 0;
  next = () => `id-${++this.n}`;
}
const context = {
  conflict: () => domainError('CAMBIO', ''),
  missing: () => domainError('FALTA', ''),
};
type Answer = () => Promise<unknown>;
const down: Answer = () => Promise.reject(new ApiError('NETWORK_FAILED', 0));
const rejected: Answer = () => Promise.reject(new ApiError('REFERENCE_INVALID', 422));
const done: Answer = async () => ({});

function setup(...answers: Answer[]) {
  const sent: { path: string; key?: string; version?: unknown; body?: unknown }[] = [];
  const http = {
    raw: (_: string, path: string, options: object) => {
      sent.push({ path, ...options });
      return (answers.shift() ?? done)();
    },
  } as unknown as TravelerApi;
  const accounts = new Signed();
  const api = new AccountApi(http, accounts, new Ids());
  const add = (title: string, version = 1) =>
    api.create('/trips/{tripId}/origins', 1, ([id]) => ({
      path: { tripId: 't' },
      version,
      body: { id, name: title, countryName: '', point: null },
    }));
  return { api, sent, accounts, add };
}

describe('AccountApi (TV2-011)', () => {
  afterEach(() => vi.useRealTimers());

  it('repetir un alta que se quedó sin respuesta reutiliza clave, id y versión', async () => {
    const { add, sent } = setup(down, done);
    await expect(add('Lima', 1)).rejects.toThrow();
    // La pantalla se ha recargado entre medias y ya va por otra versión.
    expect((await add('Lima', 2)).ids).toEqual([(sent[0].body as { id: string }).id]);
    expect(sent[1]).toEqual(sent[0]);
  });

  it('otra alta, o la misma tras una respuesta clara o pasado un rato, es nueva', async () => {
    vi.useFakeTimers();
    const { add, sent } = setup(down, done, rejected, done, down, done);
    await expect(add('Lima')).rejects.toThrow();
    await add('Quito');
    await expect(add('Lima')).rejects.toThrow();
    expect(sent[2].key).toBe(sent[0].key);
    await add('Lima');
    await expect(add('Cali')).rejects.toThrow();
    vi.advanceTimersByTime(11 * 60_000);
    await add('Cali');
    expect(new Set(sent.map((s) => s.key)).size).toBe(5);
  });

  it('los cambios de un viaje van en fila y una lectura espera a que acaben', async () => {
    const { api } = setup();
    const order: string[] = [];
    let release!: () => void;
    const first = api.command('t', context, async () => {
      await new Promise<void>((resolve) => (release = resolve));
      order.push('primero');
      return ok(1);
    });
    const second = api.command('t', context, async () => ok(order.push('segundo')));
    const read = api.query('t', async () => order.push('lectura'));
    await api.query('otro', async () => order.push('otro viaje'));
    release();
    await Promise.all([first, second, read]);
    expect(order).toEqual(['otro viaje', 'primero', 'segundo', 'lectura']);
  });

  it('junta las lecturas iguales, pero nunca reutiliza una anterior a un cambio', async () => {
    const { api, sent } = setup();
    await Promise.all([api.read('/me', {}), api.read('/me', {})]);
    expect(sent).toHaveLength(1);
    const old = api.read('/me', {});
    const change = api.change('post', '/me/seen-notifications', { body: { keys: [] } });
    await Promise.all([old, change, api.read('/me', {})]);
    expect(sent.filter((s) => s.path === '/me')).toHaveLength(2);
  });

  it('una lectura vale un minuto; un cambio en otro viaje no la descarta', async () => {
    vi.useFakeTimers();
    const { api, sent } = setup();
    const read = (tripId: string) => api.read('/trips/{tripId}', { path: { tripId } });
    await read('a');
    await read('a');
    await api.change('delete', '/trips/{tripId}', { path: { tripId: 'b' }, version: 1 });
    await read('a');
    expect(sent).toHaveLength(2);
    api.readAfresh('a');
    await read('a');
    vi.advanceTimersByTime(61_000);
    await read('a');
    expect(sent).toHaveLength(4);
  });

  it('lo ya leído no se entrega sin sesión, y los datos personales se piden siempre', async () => {
    const { api, accounts, sent } = setup();
    const path = { tripId: 'a', memberId: 'm' };
    const personal = () => api.read('/trips/{tripId}/members/{memberId}/personal-data', { path });
    await personal();
    await personal();
    expect(sent).toHaveLength(2);
    await api.read('/me', {});
    accounts.signed = false;
    await expect(api.read('/me', {})).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
  });

  it('una lectura fallida no se recuerda', async () => {
    const { api } = setup(down, done);
    await expect(api.read('/me', {})).rejects.toThrow();
    await expect(api.read('/me', {})).resolves.toEqual({});
  });

  it('pasarse de peticiones se avisa: si no, los viajes faltarían sin explicación', async () => {
    const { api, accounts } = setup(() => Promise.reject(new ApiError('RATE_LIMITED', 429)));
    await expect(api.read('/me', {})).rejects.toThrow();
    expect(accounts.problems).toEqual(['unavailable']);
  });

  it('sin sesión no sale ninguna petición', async () => {
    const { api, accounts, sent } = setup();
    accounts.signed = false;
    await expect(api.read('/me', {})).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
    expect(sent).toEqual([]);
  });

  it('avisa de que la cuenta no responde, no de un rechazo normal', async () => {
    const { api, accounts } = setup(down, rejected);
    await expect(api.read('/me', {})).rejects.toThrow();
    await expect(api.read('/me', {})).rejects.toThrow();
    expect(accounts.problems).toEqual(['offline']);
  });

  it.each([
    ['VERSION_CONFLICT', 409, 'CAMBIO'],
    ['IDEMPOTENT_RESULT_GONE', 409, 'CAMBIO'],
    ['RESOURCE_NOT_FOUND', 404, 'FALTA'],
    ['NETWORK_FAILED', 0, 'ACCOUNT_OFFLINE'],
    ['PERMISSION_DENIED', 403, 'ACCOUNT_PERMISSION_DENIED'],
    ['ORIGIN_DUPLICATED', 409, 'ORIGIN_DUPLICATED'],
    ['CODIGO_NUEVO', 503, 'ACCOUNT_UNAVAILABLE'],
  ])('traduce %s (%i) a %s', (code, status, expected) => {
    expect(accountError(new ApiError(code, status), context).code).toBe(expected);
  });
});

describe('LastSeen', () => {
  it('una respuesta atrasada no pisa a otra más nueva', () => {
    const seen = new LastSeen<string>();
    seen.note('a', 2, 'nuevo');
    expect(seen.note('a', 1, 'viejo')).toBe('nuevo');
    expect(seen.get('a')).toEqual({ version: 2, value: 'nuevo' });
  });
});

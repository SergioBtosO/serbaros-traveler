import { FakeAccountCopy } from '@/shared/kernel/testing/memory-account-copy';
import {
  AccountTrips,
  type AccountProblem,
  type CopyReason,
} from '@/shared/kernel/application/account-trips';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { domainError } from '@/shared/kernel/domain/domain-error';
import { ok } from '@/shared/kernel/domain/result';
import { AccountApi, COPIED_PARTS } from './account-api';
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
  readonly reasons: CopyReason[] = [];
  override account = () => (this.signed ? 'ana' : null);
  override copying = () => this.reasons.length > 0;
  override startCopying = (reason: CopyReason) => void this.reasons.push(reason);
  override recovered = () => void this.reasons.splice(0);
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
    rawAll: (path: string, options: object) => {
      sent.push({ path: `* ${path}`, ...options });
      return (answers.shift() ?? done)();
    },
    raw: (_: string, path: string, options: object) => {
      sent.push({ path, ...options });
      return (answers.shift() ?? done)();
    },
  } as unknown as TravelerApi;
  const accounts = new Signed();
  const copy = new FakeAccountCopy();
  const api = new AccountApi(http, accounts, new Ids(), copy);
  const add = (title: string, version = 1) =>
    api.create('/trips/{tripId}/origins', 1, ([id]) => ({
      path: { tripId: 't' },
      version,
      body: { id, name: title, countryName: '', point: null },
    }));
  return { api, sent, accounts, add, copy };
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
    // Sin clave van las lecturas que ponen la copia al día.
    expect(new Set(sent.flatMap((s) => s.key ?? [])).size).toBe(5);
  });

  it('un rechazo previo al alta no hace olvidar que la anterior pudo guardarse', async () => {
    const limited: Answer = () => Promise.reject(new ApiError('RATE_LIMITED', 429));
    const { add, sent } = setup(down, limited, limited, done, limited, done);
    for (let i = 0; i < 3; i++) await expect(add('Lima')).rejects.toThrow();
    await add('Lima');
    expect(new Set(sent.flatMap((s) => s.key ?? [])).size).toBe(1);
    // Sin un envío perdido antes, el límite sí es una respuesta: el siguiente sale con lo de ahora.
    await expect(add('Quito', 1)).rejects.toThrow();
    await add('Quito', 2);
    const [first, second] = sent.filter((s) => (s.body as { name?: string })?.name === 'Quito');
    expect(first.key).not.toBe(second.key);
    expect(second.version).toBe(2);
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

describe('AccountApi: copia sin conexión (TV2-022)', () => {
  afterEach(() => vi.useRealTimers());
  const path = { path: { tripId: 't' } } as const;
  const member = { path: { tripId: 't', memberId: 'm' } } as const;
  const value =
    (title: string): Answer =>
    async () => ({ title });
  const flush = async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  };

  it('sin red responde con lo último y no vuelve a intentarlo hasta recuperarse', async () => {
    const { api, accounts, sent } = setup(value('Lisboa'), value('otro cambio'), down);
    await api.read('/trips/{tripId}', path);
    await api.change('post', '/me/seen-notifications', { body: { keys: [] } });
    expect(await api.read('/trips/{tripId}', path)).toEqual({ title: 'Lisboa' });
    expect(accounts.reasons).toEqual(['offline']);
    expect(accounts.problems).toEqual([]);
    const before = sent.length;
    expect(await api.read('/trips/{tripId}', path)).toEqual({ title: 'Lisboa' });
    await expect(api.read('/trips/{tripId}/plan', path)).rejects.toThrow('NETWORK_FAILED');
    await expect(api.readAll('/trips/{tripId}/memberships', path)).rejects.toThrow();
    expect(sent).toHaveLength(before);
    // Un cambio que sí llega demuestra que hay servidor.
    await api.change('delete', '/trips/{tripId}/activity', path);
    expect(accounts.copying()).toBe(false);
  });

  it('solo guarda la lista cerrada: nunca datos personales, accesos ni invitaciones', async () => {
    const { api, copy } = setup();
    await api.read('/trips/{tripId}/members/{memberId}/personal-data', member);
    await api.read('/trips/{tripId}/balance', path);
    await api.read('/trips/{tripId}/plan', path);
    await flush();
    expect(copy.parts()).toEqual(['/trips/{tripId}/plan']);
  });

  it('que fallen los datos personales no pone toda la cuenta en solo lectura', async () => {
    const { api, accounts } = setup(down);
    await expect(
      api.read('/trips/{tripId}/members/{memberId}/personal-data', member),
    ).rejects.toThrow();
    expect([accounts.copying(), accounts.problems]).toEqual([false, ['offline']]);
  });

  it('una lectura anterior a un cambio no se guarda', async () => {
    let answer: (value: unknown) => void = () => undefined;
    const { api, copy } = setup(() => new Promise((resolve) => (answer = resolve)));
    const old = api.read('/trips/{tripId}/plan', path);
    await flush();
    await api.change('delete', '/trips/{tripId}/activity', path);
    answer({ title: 'viejo' });
    await old;
    await flush();
    expect(copy.parts()).toEqual([]);
  });

  it('sin permiso para el viaje se borra su copia; con la sesión caducada no se lee', async () => {
    const gone: Answer = () => Promise.reject(new ApiError('TRIP_NOT_FOUND', 404));
    const { api, copy, accounts } = setup(done, done, gone);
    await api.read('/trips/{tripId}/plan', path);
    await flush();
    expect(copy.parts()).toHaveLength(1);
    await api.read('/me', {});
    await expect(api.read('/trips/{tripId}', path)).rejects.toThrow('TRIP_NOT_FOUND');
    await flush();
    expect(copy.parts()).toEqual([]);
    accounts.signed = false;
    accounts.reasons.push('offline');
    await expect(api.read('/trips/{tripId}/plan', path)).rejects.toThrow('SESSION_EXPIRED');
  });

  it('pasados 30 días lo dice en vez de enseñar la copia', async () => {
    const { api, copy, accounts } = setup(done, done, down);
    await api.read('/trips/{tripId}/plan', path);
    api.readAfresh('t');
    await api.read('/me', {});
    copy.blocked = true;
    await expect(api.read('/trips/{tripId}/plan', path)).rejects.toThrow('NETWORK_FAILED');
    expect(accounts.reasons).toEqual(['copy-blocked']);
  });

  it('si la red no responde, enseña la copia a los 8 segundos; sin copia, espera', async () => {
    vi.useFakeTimers();
    const hang: Answer = () => new Promise(() => undefined);
    const { api } = setup(value('Lisboa'), hang, hang);
    await api.read('/trips/{tripId}', path);
    await flush();
    api.readAfresh('t');
    let shown: unknown = null;
    void api.read('/trips/{tripId}', path).then((v) => (shown = v));
    let failed = false;
    void api.read('/trips/{tripId}/plan', path).catch(() => (failed = true));
    await vi.advanceTimersByTimeAsync(7000);
    expect(shown).toBeNull();
    await vi.advanceTimersByTimeAsync(2000);
    expect(shown).toEqual({ title: 'Lisboa' });
    expect(failed).toBe(false);
  });

  it('una red lenta que sigue respondiendo no pone la cuenta en solo lectura', async () => {
    vi.useFakeTimers();
    const hang: Answer = () => new Promise(() => undefined);
    const { api, accounts } = setup(done, hang);
    await api.read('/trips/{tripId}', path);
    await flush();
    api.readAfresh('t');
    void api.read('/trips/{tripId}', path);
    for (let i = 0; i < 6; i++) {
      await vi.advanceTimersByTimeAsync(5000);
      await api.read('/me', {});
      api.readAfresh('t');
    }
    expect(accounts.copying()).toBe(false);
    await vi.advanceTimersByTimeAsync(9000);
    expect(accounts.copying()).toBe(true);
  });

  it('borrar el viaje o salir de él borra su copia', async () => {
    for (const leave of [false, true]) {
      const { api, copy } = setup();
      await copy.save('ana', 't', '/trips/{tripId}', 1);
      await copy.save('ana', 'otro', '/trips/{tripId}', 1);
      if (leave) await api.change('post', '/trips/{tripId}/leave', path);
      else await api.change('delete', '/trips/{tripId}', { ...path, version: 1 });
      await flush();
      expect(await copy.tripIds('ana')).toEqual(['otro']);
    }
  });

  it('que no se pueda guardar la copia no estropea la lectura', async () => {
    const { api, copy } = setup(value('Lisboa'));
    copy.save = () => Promise.reject(new Error('QuotaExceededError'));
    expect(await api.read('/trips/{tripId}', path)).toEqual({ title: 'Lisboa' });
    await flush();
  });

  it('completa lo que ninguna pantalla leyó, y tras un cambio relee ese viaje', async () => {
    vi.useFakeTimers();
    const { api, copy, sent } = setup();
    api.keepCopies(['t']);
    await vi.advanceTimersByTimeAsync(9000);
    expect(sent).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(copy.parts()).toEqual([...COPIED_PARTS].sort());
    const before = sent.length;
    await api.change('delete', '/trips/{tripId}/activity', path);
    await api.change('delete', '/trips/{tripId}/activity', path);
    await vi.advanceTimersByTimeAsync(6000);
    expect(sent.length - before).toBe(2 + COPIED_PARTS.length);
  });

  it('un viaje copiado a medias no entra en las listas', async () => {
    const { api, copy } = setup();
    for (const part of COPIED_PARTS) {
      expect(await api.listableCopies()).toEqual([]);
      if (part === '* /trips/{tripId}/agenda-entries') break;
      await copy.save('ana', 't', part, 1);
      if (part !== '/trips/{tripId}/exchange-rates') continue;
      await copy.save('ana', 'a-medias', '/trips/{tripId}', 1);
      expect(await api.listableCopies()).toEqual(['t']);
      break;
    }
  });

  it('que un viaje falte en la lista no lo borra: se pregunta por él', async () => {
    vi.useFakeTimers();
    const { api, copy, sent } = setup();
    await copy.save('ana', 'sigue', '/trips/{tripId}', 1);
    api.keepCopies([]);
    await vi.advanceTimersByTimeAsync(11_000);
    expect(sent).toEqual([{ path: { tripId: 'sigue' } }]);
    expect(copy.parts()).toHaveLength(1);
  });
});

describe('AccountApi: varios viajes de una vez (TV2-024)', () => {
  const PARTS = [
    '/trips/{tripId}',
    '/trips/{tripId}/plan',
    '/trips/{tripId}/my-state',
    '/trips/{tripId}/booking-gate',
    '/trips/{tripId}/common-fund',
    '/trips/{tripId}/exchange-rates',
  ] as const;
  const LISTS = ['/trips/{tripId}/booking-items', '/trips/{tripId}/payments'] as const;
  const snapshot = (id: string, nextCursor: string | null = null) => ({
    trip: { id },
    plan: `plan ${id}`,
    myState: 'ruta',
    bookingGate: 'puerta',
    bookingItems: { items: [`partida ${id}`], nextCursor },
    payments: { items: [], nextCursor: null },
    commonFund: 'fondo',
    exchangeRates: 'tasas',
  });

  /** Un servidor con estos viajes: responde en bloque y suelto, y apunta lo que le piden. */
  function server(trips: string[], batch?: () => Response) {
    const sent: string[] = [];
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': status < 400 ? 'application/json' : 'application/problem+json' },
      });
    const http = new TravelerApi(async (input) => {
      const url = new URL(String(input), 'http://x');
      sent.push(url.pathname.replace('/api/v1', '') + url.search);
      if (url.pathname.endsWith('/trip-snapshots')) {
        const ids = url.searchParams.get('ids')!.split(',');
        return (
          batch?.() ?? json({ items: ids.filter((i) => trips.includes(i)).map((i) => snapshot(i)) })
        );
      }
      const id = url.pathname.split('/')[4];
      if (!trips.includes(id)) return json({ code: 'TRIP_NOT_FOUND' }, 404);
      return json(url.search ? { items: ['suelta'], nextCursor: null } : { id });
    });
    const accounts = new Signed();
    const copy = new FakeAccountCopy();
    const api = new AccountApi(http, accounts, new Ids(), copy);
    const readEverything = async (id: string) => {
      for (const part of PARTS) await api.read(part, { path: { tripId: id } });
      for (const part of LISTS) await api.readAll(part, { path: { tripId: id } });
    };
    return { api, sent, accounts, copy, readEverything, json };
  }

  it('cuarenta y cinco viajes son tres peticiones, y nadie pide nada más', async () => {
    const ids = Array.from({ length: 45 }, (_, i) => `v${i}`);
    const { api, sent, readEverything, copy } = server(ids);
    api.readTogether(ids);
    api.readTogether(ids);
    for (const id of ids) await readEverything(id);
    expect(sent).toHaveLength(3);
    expect(await api.read('/trips/{tripId}/plan', { path: { tripId: 'v44' } })).toBe('plan v44');
    expect(await copy.read('ana', 'v7', '* /trips/{tripId}/booking-items')).toMatchObject({
      kind: 'found',
      value: ['partida v7'],
    });
  });

  it('tras un cambio solo se vuelve a pedir ese viaje', async () => {
    const { api, sent, readEverything } = server(['a', 'b']);
    api.readTogether(['a', 'b']);
    await readEverything('a');
    await api.change('delete', '/trips/{tripId}/activity', { path: { tripId: 'a' } });
    sent.length = 0;
    api.readTogether(['a', 'b']);
    await readEverything('a');
    await readEverything('b');
    expect(sent).toEqual(['/trip-snapshots?ids=a']);
  });

  it('una lista larga se termina de leer antes de darla por buena', async () => {
    const { api, sent } = server(['a'], () => Response.json({ items: [snapshot('a', 'sigue')] }));
    api.readTogether(['a']);
    expect(await api.readAll(LISTS[0], { path: { tripId: 'a' } })).toEqual(['partida a', 'suelta']);
    expect(sent).toContain('/trips/a/booking-items?limit=200&cursor=sigue');
  });

  it('un viaje que no viene se confirma con su propia lectura, y solo con ella', async () => {
    const { api, sent, readEverything } = server(['a']);
    api.readTogether(['a', 'borrado']);
    await expect(api.read(PARTS[0], { path: { tripId: 'borrado' } })).rejects.toMatchObject({
      code: 'TRIP_NOT_FOUND',
    });
    await readEverything('a');
    expect(sent).toEqual(['/trip-snapshots?ids=a%2Cborrado', '/trips/borrado']);
  });

  it('con el límite agotado no insiste viaje a viaje', async () => {
    const { api, sent, accounts, json } = server(['a'], () => json({ code: 'RATE_LIMITED' }, 429));
    api.readTogether(['a']);
    await expect(api.read(PARTS[0], { path: { tripId: 'a' } })).rejects.toMatchObject({
      code: 'RATE_LIMITED',
    });
    expect(sent).toHaveLength(1);
    expect(accounts.problems).toContain('unavailable');
  });

  it('una API que aún no la tiene se lee como antes', async () => {
    const { api, sent, readEverything, json } = server(['a'], () =>
      json({ code: 'RESOURCE_NOT_FOUND' }, 404),
    );
    api.readTogether(['a']);
    await readEverything('a');
    expect(sent).toHaveLength(1 + PARTS.length + LISTS.length);
  });

  it('lo que llega después de un cambio no se guarda ni se reutiliza', async () => {
    let answer!: (response: Response) => void;
    const { api, sent, copy, readEverything } = server(
      ['a'],
      () => new Promise<Response>((resolve) => (answer = resolve)) as unknown as Response,
    );
    api.readTogether(['a']);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    await api.change('delete', '/trips/{tripId}/activity', { path: { tripId: 'a' } });
    answer(Response.json({ items: [snapshot('a')] }));
    await Promise.resolve();
    expect(await copy.read('ana', 'a', PARTS[1])).toMatchObject({ kind: 'missing' });
    await readEverything('a');
    expect(sent).toContain('/trips/a/plan');
  });

  it('sin red responde la copia', async () => {
    const { api, copy, accounts } = server(['a'], () => {
      throw new TypeError('sin red');
    });
    await copy.save('ana', 'a', PARTS[1], 'plan copiado');
    api.readTogether(['a']);
    expect(await api.read(PARTS[1], { path: { tripId: 'a' } })).toBe('plan copiado');
    expect(accounts.reasons).toContain('offline');
  });
});

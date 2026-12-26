import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import Dexie from 'dexie';
import { AccountCopyDb } from './account-copy-db';
import { DexieAccountCopy } from './dexie-account-copy';

const DAY = 24 * 60 * 60_000;
const START = Date.parse('2026-12-01T10:00:00Z');

function setup() {
  const options = { indexedDB: new IDBFactory(), IDBKeyRange };
  /** Cada llamada es otra pestaña sobre la misma base. */
  const tab = () => new DexieAccountCopy(new AccountCopyDb('copia', options));
  return { tab, copy: tab() };
}
const at = (days: number) => vi.setSystemTime(START + days * DAY);

describe('DexieAccountCopy (TV2-022, D-92)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at(0);
  });
  afterEach(() => vi.useRealTimers());

  it('se lee 30 días después del último contacto y luego se bloquea, sin borrarse', async () => {
    const { copy } = setup();
    await copy.open('ana');
    await copy.save('ana', 't', 'plan', { a: 1 });
    at(29);
    expect(await copy.read('ana', 't', 'plan')).toEqual({ kind: 'found', value: { a: 1 } });
    at(31);
    expect(await copy.read('ana', 't', 'plan')).toEqual({ kind: 'blocked' });
    at(-31);
    expect(await copy.read('ana', 't', 'plan')).toEqual({ kind: 'blocked' });
    at(31);
    await copy.open('ana');
    expect((await copy.read('ana', 't', 'plan')).kind).toBe('found');
  });

  it('cualquier respuesta del servidor alarga el plazo', async () => {
    const { copy } = setup();
    await copy.open('ana');
    await copy.save('ana', 't', 'plan', 1);
    at(20);
    await copy.contacted('ana');
    at(45);
    expect((await copy.read('ana', 't', 'plan')).kind).toBe('found');
  });

  it('una pestaña con una lectura a medias no resucita la copia borrada en otra', async () => {
    const { copy, tab } = setup();
    await copy.open('ana');
    await copy.save('ana', 't', 'plan', 1);
    const other = tab();
    await other.read('ana', 't', 'plan');
    await copy.erase('ana');
    await other.save('ana', 't', 'plan', 2);
    await other.contacted('ana');
    expect(await other.tripIds('ana')).toEqual([]);
    await copy.open('ana');
    expect(await copy.read('ana', 't', 'plan')).toEqual({ kind: 'missing' });
  });

  it('dos cuentas no se mezclan; la abandonada se borra a los 30 días', async () => {
    const { copy } = setup();
    await copy.open('ana');
    await copy.save('ana', 't', 'plan', 'de Ana');
    at(20);
    await copy.open('bea');
    await copy.save('bea', 't', 'plan', 'de Bea');
    await copy.purge('bea');
    expect(await copy.tripIds('ana')).toEqual(['t']);
    at(31);
    await copy.purge('bea');
    expect(await copy.tripIds('ana')).toEqual([]);
    expect(await copy.read('bea', 't', 'plan')).toEqual({ kind: 'found', value: 'de Bea' });
  });

  it('la copia de otra cuenta queda por decidir hasta que se conserva o caduca (D-153)', async () => {
    const { copy } = setup();
    await copy.open('ana');
    await copy.open('bea');
    expect(await copy.undecided('bea')).toEqual([]);
    await copy.save('ana', 't', 'plan', 1);
    expect(await copy.undecided('bea')).toEqual(['ana']);
    expect(await copy.undecided('ana')).toEqual([]);

    await copy.keep('ana', 'bea');
    expect(await copy.undecided('bea')).toEqual([]);
    expect(await copy.undecided('eva')).toEqual(['ana']);

    // Ana volvió a entrar: se pregunta de nuevo.
    await copy.open('ana');
    expect(await copy.undecided('bea')).toEqual(['ana']);
    at(31);
    expect(await copy.undecided('bea')).toEqual([]);
  });

  it('sabe qué falta, de cuándo es lo más antiguo y olvida un solo viaje', async () => {
    const { copy } = setup();
    await copy.open('ana');
    await copy.save('ana', 't', 'plan', 1);
    at(1);
    await copy.save('ana', 't', 'agenda', 1);
    await copy.save('ana', 'u', 'plan', 1);
    expect(await copy.savedAt('ana', 't')).toBe(START);
    const since = START + DAY / 2;
    expect(await copy.outdated('ana', 't', ['plan', 'agenda', 'pagos'], since)).toEqual([
      'plan',
      'pagos',
    ]);
    await copy.forgetTrip('ana', 't');
    expect(await copy.tripIds('ana')).toEqual(['u']);
    await copy.clear();
    expect(await copy.tripIds('ana')).toEqual([]);
  });

  describe('sin base todavía', () => {
    const before = Dexie.dependencies.indexedDB;
    beforeEach(() => (Dexie.dependencies.indexedDB = new IDBFactory()));
    afterEach(() => (Dexie.dependencies.indexedDB = before));
    const fresh = () => {
      const { indexedDB } = Dexie.dependencies;
      return new DexieAccountCopy(new AccountCopyDb('nueva', { indexedDB, IDBKeyRange }));
    };

    it('la purga del arranque no la crea', async () => {
      await fresh().purge(null);
      expect(await fresh().undecided('ana')).toEqual([]);
      expect(await Dexie.dependencies.indexedDB.databases()).toEqual([]);
    });

    it('la purga del arranque no estropea la primera entrada', async () => {
      const copy = fresh();
      await Promise.all([copy.purge(null), copy.open('ana')]);
      await copy.save('ana', 't', 'plan', 1);
      expect(await copy.tripIds('ana')).toEqual(['t']);
    });
  });
});

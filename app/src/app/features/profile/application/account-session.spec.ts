import { FakeAccountCopy } from '@/shared/kernel/testing/memory-account-copy';
import {
  FakeAccountGateway,
  FixedAccountSwitch,
  InMemoryAccountMarkStore,
  RecordingAccountNavigator,
} from '../testing/account-doubles';
import { NO_MARKS, type AccountMarks, type AccountPerson } from './account-ports';
import { AccountSession } from './account-session';

const ANA: AccountPerson = { id: 'ana', version: 1, name: 'Ana', email: 'ana@example.com' };
const BEA: AccountPerson = { ...ANA, id: 'bea', name: 'Bea' };
const known: AccountMarks = {
  ...NO_MARKS,
  account: { id: 'ana', ended: false, tripIds: ['t1'] },
};
/** Deja acabar lo que quedó en segundo plano. */
const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

function setup(marks: AccountMarks = NO_MARKS, enabled: boolean | null = true) {
  const store = new InMemoryAccountMarkStore(marks);
  const gateway = new FakeAccountGateway();
  const accountSwitch = new FixedAccountSwitch(enabled);
  const navigator = new RecordingAccountNavigator();
  const copy = new FakeAccountCopy();
  const open = () => new AccountSession(gateway, store, accountSwitch, navigator, copy);
  return { copy, store, gateway, accountSwitch, navigator, open, session: open() };
}

describe('AccountSession (TV2-020)', () => {
  describe('sin cuenta', () => {
    it('no sale ninguna petición', async () => {
      const { session, gateway } = setup();
      await session.start();
      session.listed(['t1']);
      session.failed('offline');
      await session.recheck();
      expect(gateway.calls).toBe(0);
      expect(session.state()).toEqual({
        signedIn: false,
        hasAccount: false,
        person: null,
        notice: null,
        copying: false,
        otherCopy: false,
      });
      expect(session.has('t1')).toBe(false);
    });

    it('un despliegue con las cuentas apagadas ignora lo guardado sin borrarlo', async () => {
      const { session, gateway, store } = setup(known, false);
      await session.start();
      expect([session.signedIn(), gateway.calls]).toEqual([false, 0]);
      expect(store.marks).toEqual(known);
      expect(await session.offered()).toBe(false);
    });

    it('si no se pueden leer las marcas, la app sigue sin cuenta', async () => {
      const { session, store } = setup(known);
      store.failing = true;
      await session.start();
      expect(session.signedIn()).toBe(false);
    });
  });

  describe('entrar', () => {
    it('deja la marca, sale y al volver sabe quién es', async () => {
      const { session, open, gateway, navigator, store } = setup();
      await session.enter();
      expect(navigator.visited).toEqual(['entrar /viajes']);
      expect(store.marks.entering).toBe(true);
      gateway.answer = { kind: 'signed-in', person: ANA };
      const back = open();
      await back.start();
      expect(back.state()).toMatchObject({ signedIn: true, person: ANA, notice: null });
      expect(JSON.stringify(store.marks)).not.toMatch(/Ana|example/);
    });

    it('sin conexión, o sin poder guardar la marca, no sale de la app', async () => {
      const { session, gateway, navigator, store } = setup();
      gateway.answer = { kind: 'offline' };
      await session.enter();
      expect(session.state().notice).toBe('offline');
      gateway.answer = { kind: 'expired' };
      store.failing = true;
      await session.enter();
      expect(session.state().notice).toBe('unavailable');
      expect(navigator.visited).toEqual([]);
    });

    it('un error de la pantalla de acceso se cuenta y no deja la entrada a medias', async () => {
      const { session, store } = setup({ ...NO_MARKS, entering: true });
      await session.start();
      session.loginFailed('LOGIN_EXPIRED');
      expect(session.state().notice).toBe('login-expired');
      session.loginFailed('ALGO_NUEVO');
      expect(session.state().notice).toBe('login-failed');
      await settle();
      expect(store.marks.entering).toBe(false);
    });

    it('con otra cuenta no queda ningún viaje de la anterior', async () => {
      const { session, gateway, store } = setup({ ...known, entering: true });
      gateway.answer = { kind: 'signed-in', person: BEA };
      await session.start();
      expect(session.has('t1')).toBe(false);
      expect(store.marks.account).toEqual({ id: 'bea', ended: false, tripIds: [] });
    });
  });

  describe('volver a abrir la app', () => {
    it('arranca con lo guardado, sin esperar a la red', async () => {
      const { session, gateway } = setup(known);
      gateway.me = () => new Promise(() => undefined);
      await session.start();
      expect([session.signedIn(), session.has('t1')]).toEqual([true, true]);
    });

    it.each(['offline', 'unavailable'] as const)('%s no es «sin sesión»', async (kind) => {
      const { session, gateway, store } = setup(known);
      gateway.answer = { kind };
      await session.start();
      await settle();
      expect(session.state()).toMatchObject({ signedIn: true, notice: kind });
      expect(store.marks).toEqual(known);
      // Sin red se lee de la copia. «No disponible» puede ser solo el límite de peticiones.
      const copying = kind === 'offline';
      session.listed(['t1']);
      expect(session.state()).toMatchObject({ copying, notice: copying ? kind : null });
    });

    it('caducada: conserva los viajes, para poder decir por qué no se abren', async () => {
      const { session, open } = setup(known);
      await session.start();
      await settle();
      expect(session.state()).toMatchObject({
        signedIn: false,
        hasAccount: true,
        notice: 'session-expired',
      });
      expect(session.has('t1')).toBe(true);
      const reloaded = open();
      await reloaded.start();
      expect(reloaded.state().notice).toBe('session-expired');
    });

    it('revocada: olvida los viajes', async () => {
      const { session, gateway, store } = setup(known);
      gateway.answer = { kind: 'revoked' };
      await session.start();
      await settle();
      expect(session.state()).toMatchObject({ hasAccount: false, notice: 'session-revoked' });
      expect(session.has('t1')).toBe(false);
      expect(store.marks.account).toBeNull();
    });

    it('si la sesión del navegador es de otra persona, vuelve a cargar', async () => {
      const { session, gateway, navigator } = setup(known);
      gateway.answer = { kind: 'signed-in', person: BEA };
      await session.start();
      await settle();
      expect(session.has('t1')).toBe(false);
      expect(navigator.visited).toEqual(['/viajes']);
    });
  });

  it('una lista pedida antes de crear un viaje no lo olvida', async () => {
    const { session, store } = setup(known);
    await session.start();
    session.listed(['nuevo']);
    session.listed(['t1']);
    await settle();
    expect(session.has('nuevo')).toBe(true);
    expect(store.marks.account?.tripIds).toEqual(['t1', 'nuevo']);
  });

  describe('salir', () => {
    it('cierra Traveler, después el proveedor, y al volver no queda nada pendiente', async () => {
      const { session, open, navigator, store } = setup(known);
      await session.start();
      await session.leave();
      expect(session.has('t1')).toBe(false);
      expect(navigator.visited).toEqual(['salir https://acceso.example/fin']);
      expect(store.marks).toEqual({ entering: false, account: null, leaving: 'provider' });
      navigator.back = true;
      await open().start();
      expect(store.marks).toEqual(NO_MARKS);
    });

    it('sin conexión ya no hay cuenta aquí, y el cierre se termina al abrir la app', async () => {
      const { session, open, gateway, navigator, store } = setup(known);
      await session.start();
      gateway.logoutUrl = null;
      await session.leave();
      expect(navigator.visited).toEqual(['/bienvenida']);
      const again = open();
      await again.start();
      await settle();
      expect(again.state()).toMatchObject({ hasAccount: false, notice: 'sign-out-pending' });
      await again.enter();
      expect(navigator.visited).toEqual(['/bienvenida']);
      gateway.logoutUrl = 'https://acceso.example/fin';
      const later = open();
      await later.start();
      await settle();
      expect(later.state().notice).toBe('provider-open');
      expect(store.marks.leaving).toBe('provider');
    });
  });

  it('al volver a la pestaña ve lo que pasó en otra', async () => {
    const { session, store, navigator, gateway } = setup(known);
    gateway.answer = { kind: 'signed-in', person: ANA };
    await session.start();
    await settle();
    store.marks = { ...known, account: { ...known.account!, tripIds: ['t2'] } };
    await session.recheck();
    expect(session.has('t2')).toBe(true);
    store.marks = NO_MARKS;
    await session.recheck();
    expect(navigator.visited).toEqual(['/']);
  });

  it('renombrar no toca la cuenta si la sesión es de otra persona', async () => {
    const { session, gateway } = setup(known);
    gateway.answer = { kind: 'offline' };
    await session.start();
    await settle();
    gateway.answer = { kind: 'signed-in', person: BEA };
    expect(await session.rename('Ana B')).toMatchObject({ ok: false });
    gateway.answer = { kind: 'signed-in', person: ANA };
    expect(await session.rename('Ana B')).toMatchObject({ ok: true, value: { name: 'Ana B' } });
  });

  describe('copia sin conexión (TV2-022)', () => {
    const signedIn = async () => {
      const all = setup(known);
      all.gateway.answer = { kind: 'signed-in', person: ANA };
      await all.session.start();
      await settle();
      return all;
    };

    it('se abre cuando el servidor confirma la cuenta; al arrancar se purgan las demás', async () => {
      const { copy } = await signedIn();
      expect([...copy.accounts]).toEqual(['ana']);
      expect(copy.purged).toEqual(['ana']);
      const nobody = setup();
      await nobody.session.start();
      expect(nobody.copy.purged).toEqual([null]);
    });

    it('si la cuenta se confirma cuando las pantallas ya usan la copia, sigue hasta recargar', async () => {
      const { session, gateway, copy } = setup(known);
      let answer!: (value: Awaited<ReturnType<typeof gateway.me>>) => void;
      gateway.me = () => new Promise((resolve) => (answer = resolve));
      await session.start();
      session.startCopying('offline');
      answer({ kind: 'signed-in', person: ANA });
      await settle();
      expect(session.state()).toMatchObject({
        copying: true,
        notice: 'back-online',
        person: ANA,
      });
      expect(copy.accounts.has('ana')).toBe(true);
    });

    it('avisa cuando el servidor vuelve, una vez, y sigue en solo lectura hasta recargar', async () => {
      const { session, gateway } = await signedIn();
      session.startCopying('offline');
      gateway.answer = { kind: 'offline' };
      await session.probe();
      expect(session.state()).toMatchObject({ copying: true, notice: 'offline' });
      gateway.answer = { kind: 'signed-in', person: ANA };
      await session.probe();
      expect(session.state()).toMatchObject({ copying: true, notice: 'back-online' });
      session.dismiss();
      const calls = gateway.calls;
      await session.probe();
      expect([gateway.calls, session.state().notice]).toEqual([calls, null]);
      session.recovered();
      expect(session.copying()).toBe(false);
    });

    it('al salir y al revocarse se borra; al caducar se conserva', async () => {
      const out = await signedIn();
      await out.session.leave();
      expect(out.copy.accounts.size).toBe(0);

      const revoked = await signedIn();
      revoked.session.failed('session-revoked');
      await settle();
      expect(revoked.copy.accounts.size).toBe(0);

      const ended = await signedIn();
      ended.session.startCopying('offline');
      ended.session.failed('session-expired');
      await settle();
      expect(ended.copy.accounts.size).toBe(1);
      expect([ended.session.account(), ended.session.copying()]).toEqual([null, false]);
    });

    describe('de otra cuenta (D-153)', () => {
      /** Bea entra donde a Ana le caducó la sesión. `open` es volver a abrir la app. */
      const beaEnters = async () => {
        const all = setup({ ...NO_MARKS, entering: true, account: known.account });
        await all.copy.open('ana');
        all.gateway.answer = { kind: 'signed-in', person: BEA };
        const open = async () => {
          const session = all.open();
          await session.start();
          await settle();
          return session;
        };
        return { ...all, open, session: await open() };
      };

      it('pregunta, y mientras no se decida la conserva y vuelve a preguntar', async () => {
        const { session, copy, open } = await beaEnters();
        expect(session.state().otherCopy).toBe(true);
        expect([...copy.accounts].sort()).toEqual(['ana', 'bea']);
        expect((await open()).state().otherCopy).toBe(true);
      });

      it('borrarla no toca la propia', async () => {
        const { session, copy } = await beaEnters();
        expect(await session.eraseOtherCopies()).toBe(true);
        expect(session.state().otherCopy).toBe(false);
        expect([...copy.accounts]).toEqual(['bea']);
      });

      it('si no se puede borrar, lo dice y sigue pendiente', async () => {
        const { session, copy } = await beaEnters();
        copy.erase = () => Promise.reject(new Error('sin acceso'));
        expect(await session.eraseOtherCopies()).toBe(false);
        expect(session.state().otherCopy).toBe(true);
      });

      it('si la sesión se revoca con la pregunta abierta, borrar sigue borrando', async () => {
        const { session, copy } = await beaEnters();
        session.failed('session-revoked');
        await settle();
        expect(await session.eraseOtherCopies()).toBe(true);
        expect(copy.accounts.size).toBe(0);
      });

      it('conservarla no vuelve a preguntar', async () => {
        const { session, copy, open } = await beaEnters();
        await session.keepOtherCopies();
        expect(session.state().otherCopy).toBe(false);
        expect(copy.accounts.has('ana')).toBe(true);
        expect((await open()).state().otherCopy).toBe(false);
      });

      it('si vuelve la misma persona, no hay nada que preguntar', async () => {
        const { session } = await signedIn();
        expect(session.state().otherCopy).toBe(false);
      });
    });
  });
});

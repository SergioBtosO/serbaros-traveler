import { expect, test, type Page } from '@playwright/test';
import {
  openTab,
  sharedApi,
  signIn,
  TABS,
  TRIP,
  tryEverything,
  writes,
  type SharedApi,
} from './shared-trip';

import { waitForSwPrecache } from './sw-precache';

/** Copia sin conexión de los viajes de la cuenta (TV2-022) contra una API simulada. */
const home = (page: Page) => page.getByRole('heading', { level: 1, name: 'Mis viajes' });
const banner = (page: Page) => page.getByTestId('account-banner');

/** Todo lo que hay en las bases de datos de la app, como texto. */
const stored = (page: Page, name: RegExp) =>
  page.evaluate(async (source) => {
    const found: Record<string, unknown[]> = {};
    for (const { name: db } of await indexedDB.databases()) {
      if (!db || !new RegExp(source).test(db)) continue;
      const open = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(db);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      for (const store of open.objectStoreNames) {
        found[`${db}/${store}`] = await new Promise((resolve) => {
          const request = open.transaction(store).objectStore(store).getAll();
          request.onsuccess = () => resolve(request.result);
        });
      }
      open.close();
    }
    return JSON.stringify(found);
  }, name.source);
const COPY = /account-copy$/;

/** Espera a que el inicio termine de leer: salir antes corta sus peticiones y deja la copia a medias. */
async function homeCopied(page: Page): Promise<void> {
  await expect(home(page)).toBeAttached();
  for (const part of ['plan', 'payments', 'common-fund', 'exchange-rates', 'booking-items']) {
    await expect.poll(() => stored(page, COPY), { timeout: 15_000 }).toContain(`{tripId}/${part}"`);
  }
}

/** Pasa por el inicio, el resumen y la agenda con conexión, y la pierde. Balance no se ha abierto nunca. */
async function goOffline(page: Page, start: Partial<SharedApi> = {}): Promise<SharedApi> {
  const api = await sharedApi(page, { role: 'owner', ...start });
  await signIn(page);
  await homeCopied(page);
  await openTab(page, 'planificador/resumen');
  await openTab(page, 'agenda');
  await expect.poll(() => stored(page, COPY)).toContain('/experiences');
  api.session = 'offline';
  api.calls.length = 0;
  return api;
}

test('sin conexión se consulta todo el viaje y se dice de cuándo es', async ({ page }) => {
  const api = await goOffline(page);
  await page.goto('/viajes');
  await expect(page.getByText('Andalucía').first()).toBeVisible();
  await expect(banner(page)).toContainText('como estaban la última vez');

  await openTab(page, 'planificador');
  await expect(page.getByTestId('trip-copy-notice')).toContainText(/Solo lectura.* el \d+ de /s);
  await expect(page.getByText('Sevilla').filter({ visible: true }).first()).toBeVisible();
  await openTab(page, 'reservas');
  await page.getByRole('tab', { name: /Alojamientos/ }).click();
  await expect(page.getByText('LOC-FICTICIO').first()).toBeVisible();
  await openTab(page, 'agenda');
  await expect(page.getByText('Alcázar').first()).toBeVisible();
  await openTab(page, 'balance › Liquidar');
  await expect(page.getByText('Este viaje está en tu cuenta y ahora no se puede leer')).toHaveCount(
    0,
  );
  await expect(page.getByRole('main')).toContainText('Bea');

  api.session = 'open';
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(banner(page)).toContainText('vuelve a responder');
  await banner(page).getByRole('button', { name: 'Actualizar' }).click();
  await expect(page.getByTestId('trip-copy-notice')).toHaveCount(0);
  await expect(banner(page)).toHaveCount(0);
  await expect(page.getByTestId('balance-rates-btn')).toBeVisible();
});

for (const tab of TABS.filter((name) => name !== 'planificador/accesos')) {
  test(`sin conexión, quien administra no puede cambiar nada en ${tab}`, async ({ page }) => {
    const api = await goOffline(page);
    await openTab(page, tab);
    await expect(page.getByTestId('trip-copy-notice')).toBeVisible();
    await expect(page.getByTestId('contextual-extended-fab')).toHaveCount(0);
    expect(await tryEverything(page)).toEqual([]);
    expect(writes(api)).toEqual([]);
  });
}

test('en la lista, quien administra no puede cambiar ni borrar nada', async ({ page }) => {
  const api = await goOffline(page);
  await page.goto('/viajes');
  const card = page.locator('tr-trip-card');
  await expect(card).toBeVisible();
  await expect(banner(page)).toBeVisible();
  await card.getByRole('button', { name: /Acciones del viaje/ }).click();
  await expect(page.getByLabel('Quién puede ver Andalucía')).toBeVisible();
  await expect(page.getByLabel(/(Eliminar|Editar) viaje/)).toHaveCount(0);
  expect(writes(api)).toEqual([]);
});

test('si la red se pierde con el viaje abierto, pasa a solo lectura y dice la fecha', async ({
  page,
}) => {
  const api = await sharedApi(page, { role: 'owner' });
  await signIn(page);
  await homeCopied(page);
  await openTab(page, 'agenda');
  await expect.poll(() => stored(page, COPY)).toContain('/experiences');
  await expect(page.getByTestId('trip-copy-notice')).toHaveCount(0);
  api.session = 'offline';
  await page.getByRole('link', { name: 'Balance' }).filter({ visible: true }).first().click();
  await expect(page.getByTestId('trip-copy-notice')).toContainText(/Solo lectura.* el \d+ de /s);
  await expect(page.getByTestId('contextual-extended-fab')).toHaveCount(0);
  await expect(page.getByRole('main')).toContainText('Bea');
});

test.describe('con Service Worker', () => {
  test.use({ serviceWorkers: 'allow' });

  test('sin red de verdad, la app se abre y enseña el viaje', async ({ page, context }) => {
    const api = await sharedApi(page, { role: 'owner' });
    await signIn(page);
    await waitForSwPrecache(page);
    await page.reload();
    await homeCopied(page);
    await openTab(page, 'agenda');
    await expect.poll(() => stored(page, COPY)).toContain('/experiences');
    api.session = 'offline';
    await context.setOffline(true);
    await page.goto(`/viajes/${TRIP}/balance`);
    await expect(page.getByTestId('trip-copy-notice')).toContainText('Solo lectura');
    await expect(page.getByRole('main')).toContainText('Bea');
    const cached = await page.evaluate(async () => {
      const urls: string[] = [];
      for (const name of await caches.keys())
        for (const request of await (await caches.open(name)).keys()) urls.push(request.url);
      return urls;
    });
    expect(cached.filter((url) => url.includes('/api/'))).toEqual([]);
  });
});

test('un viaje copiado a medias no deja la lista sin los demás', async ({ page }) => {
  await goOffline(page);
  await page.evaluate(async () => {
    const name = (await indexedDB.databases()).find((db) =>
      db.name?.endsWith('account-copy'),
    )!.name!;
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const tx = request.result.transaction('parts', 'readwrite');
        const cursor = tx.objectStore('parts').openCursor();
        cursor.onsuccess = () => {
          if (!cursor.result) return;
          if (cursor.result.value.part.endsWith('/payments')) cursor.result.delete();
          cursor.result.continue();
        };
        tx.oncomplete = () => {
          request.result.close();
          resolve();
        };
      };
    });
  });
  await page.goto('/viajes');
  await expect(banner(page)).toBeVisible();
  await expect(banner(page)).toContainText('Si falta alguno');
  await expect(page.getByText('Empieza tu primer viaje')).toBeVisible();
  await expect(page.getByText('No se pudo')).toHaveCount(0);
});

test('un viaje nuevo sin conexión se crea en el dispositivo', async ({ page }) => {
  await goOffline(page);
  await page.goto('/viajes');
  await expect(banner(page)).toBeVisible();
  await page.getByRole('button', { name: 'Nuevo viaje' }).filter({ visible: true }).first().click();
  await expect(page.locator('#trip-title')).toBeVisible();
  await expect(banner(page)).toBeAttached();
  await expect(page.getByRole('radio', { name: /En mi cuenta/ })).toHaveCount(0);
});

test('la copia no lleva correos ni datos personales', async ({ page }) => {
  const api = await sharedApi(page, { role: 'owner' });
  await signIn(page);
  await openTab(page, 'planificador/accesos');
  await expect(page.getByTestId('access-people')).toContainText('carla@example.com');
  await openTab(page, 'planificador/integrantes');
  await page.getByRole('button', { name: /Editar.*Bea/ }).click();
  await expect.poll(() => api.calls.some((call) => call.endsWith('/personal-data'))).toBe(true);
  await page.waitForLoadState('networkidle');
  const all = await stored(page, /./);
  expect(all).toContain('Hotel Sevilla');
  expect(all).not.toMatch(/@example\.com|X0000001T/);
});

test('salir borra la copia aunque no haya conexión; caducar la bloquea', async ({ page }) => {
  const api = await goOffline(page);
  api.session = 'none';
  await page.goto(`/viajes/${TRIP}/reservas`);
  await expect(banner(page)).toContainText('Tu sesión ha caducado');
  await expect(page.getByText('Hotel Sevilla')).toHaveCount(0);
  expect(await stored(page, COPY)).toContain('Hotel Sevilla');

  await banner(page).getByRole('button', { name: 'Entrar' }).click();
  await expect(banner(page)).toHaveCount(0);
  api.session = 'offline';
  await page.goto('/perfil');
  await page.getByRole('main').getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.getByTestId('confirm-dialog-ok').click();
  await expect(page).toHaveURL(/\/bienvenida$/);
  expect(await stored(page, COPY)).not.toMatch(/Hotel Sevilla|b001/);
});

test.describe('la copia de otra cuenta (D-153)', () => {
  const dialog = (page: Page) => page.getByRole('alertdialog');
  const ask = 'Queda una copia de otra cuenta en este navegador';

  /** A Bea le caduca la sesión y otra persona, sin viajes, entra en el mismo navegador. */
  async function someoneElseEnters(page: Page): Promise<void> {
    const api = await sharedApi(page, { role: 'owner' });
    await signIn(page);
    await homeCopied(page);
    api.session = 'none';
    await page.goto('/viajes');
    await expect(banner(page)).toContainText('Tu sesión ha caducado');
    await expect(dialog(page)).toHaveCount(0);
    Object.assign(api, { account: 'b009', name: 'Luis', role: null });
    await banner(page).getByRole('button', { name: 'Entrar' }).click();
    await expect(dialog(page)).toContainText(ask);
    await expect(dialog(page)).not.toContainText(/Bea|Andalucía/);
  }

  test('se puede borrar', async ({ page }) => {
    await someoneElseEnters(page);
    expect(await stored(page, COPY)).toContain('Hotel Sevilla');
    await dialog(page).getByRole('button', { name: 'Borrar la copia' }).click();
    await expect(dialog(page)).toHaveCount(0);
    expect(await stored(page, COPY)).not.toMatch(/Hotel Sevilla|b001/);
    await page.reload();
    await expect(home(page)).toBeAttached();
    await page.waitForLoadState('networkidle');
    await expect(dialog(page)).toHaveCount(0);
  });

  test('cerrar sin elegir la deja y vuelve a preguntar; conservarla, no', async ({ page }) => {
    await someoneElseEnters(page);
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await page.reload();
    await expect(dialog(page)).toContainText(ask);

    await dialog(page).getByRole('button', { name: 'Conservarla' }).click();
    await expect(dialog(page)).toContainText('cuando pasen 30 días');
    const understood = dialog(page).getByRole('button', { name: 'Entendido' });
    await expect(understood).toBeFocused();
    await understood.click();
    await expect(dialog(page)).toHaveCount(0);
    expect(await stored(page, COPY)).toContain('Hotel Sevilla');
    await page.reload();
    await expect(home(page)).toBeAttached();
    await page.waitForLoadState('networkidle');
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByText('Andalucía')).toHaveCount(0);
  });
});

test('pasados 30 días sin conexión la copia no se enseña', async ({ page }) => {
  await goOffline(page);
  await page.clock.setSystemTime(Date.now() + 31 * 24 * 60 * 60_000);
  await page.goto(`/viajes/${TRIP}/reservas`);
  await expect(banner(page)).toContainText('más de 30 días');
  await expect(page.getByText('Hotel Sevilla')).toHaveCount(0);
});

import { expect, test, type Page } from '@playwright/test';
import { waitForSwPrecache } from '../sw-precache';
import { submitTripModal } from '../trip-modal';
import savedMapV2 from '../../../docs/testing/fixtures/legacy/localstorage-saved-map-v2.json';
import savedMapV3 from '../../../docs/testing/fixtures/legacy/localstorage-saved-map-v3.json';

const LEGACY_DIR = '../docs/testing/fixtures/legacy';

async function startAs(page: Page, name: string) {
  await page.goto('/');
  await expect(page).toHaveURL(/\/bienvenida$/, { timeout: 10_000 });
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill(name);
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
}

test('TV1-040a: instalación limpia restaura export-unificado, export-un-viaje-v3 y detecta legacy v3/v2', async ({
  page,
}) => {
  test.setTimeout(60_000);

  // 1. Sembrar claves legacy v3 y v2 en LocalStorage en instalación limpia.
  await page.addInitScript(
    ({ v3, v2 }) => {
      if (sessionStorage.getItem('__e2e_v3v2_seeded')) return;
      sessionStorage.setItem('__e2e_v3v2_seeded', '1');
      localStorage.setItem('geotracker_saved_map_v3', JSON.stringify(v3));
      localStorage.setItem('geotracker_saved_map_v2', JSON.stringify(v2));
    },
    { v3: savedMapV3, v2: savedMapV2 },
  );

  await startAs(page, 'Viajera Restore');
  const notice = page.getByTestId('legacy-data-notice');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('Hemos encontrado datos de la versión anterior');

  // 2. Importar export-unificado.json y export-un-viaje-v3.json en /respaldo.
  await page.goto('/respaldo');
  for (const fileName of ['export-unificado.json', 'export-un-viaje-v3.json']) {
    await page.getByLabel('Archivo JSON (máximo 50 MB)').setInputFiles(`${LEGACY_DIR}/${fileName}`);
    await expect(page.getByTestId('import-preview')).toBeVisible();
    await page.getByRole('button', { name: 'Importar', exact: true }).click();
    await expect(page.getByText(/Importación completada/)).toBeVisible();
  }

  // Verificar que los viajes restaurados están en /viajes sin sobrescrituras silenciosas.
  await page.goto('/viajes');
  const cards = page.locator('[data-trip-id]');
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThanOrEqual(2);
});

test('TV1-040a: upgrade de IndexedDB desde v6 a v7 conserva todos los registros', async ({
  page,
}) => {
  test.setTimeout(60_000);

  // 1. Crear un viaje y aporte reales usando la app para obtener registros válidos.
  await startAs(page, 'Viajera Upgrade');
  await page.goto('/viajes/nuevo');
  const modal = page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });
  await modal.getByLabel('Título del viaje').fill('Viaje Migrado v6');
  await submitTripModal(modal, 'Iniciar viaje');
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
  const tripId = page.url().match(/\/viajes\/([0-9a-f-]{36})\/planificador$/)![1]!;

  // D-70: en borrador el Balance solo simula; se aprueba la ruta en Reservas antes de aportar.
  await page.goto(`/viajes/${tripId}/reservas`);
  await page
    .getByTestId('booking-gate')
    .getByRole('button', { name: 'Aprobar y empezar a reservar' })
    .click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Aprobar igualmente' }).click();
  await expect(page.getByTestId('bookings-pill')).toContainText('Reservas en curso');
  await page.goto(`/viajes/${tripId}/balance`);
  await page.getByRole('tab', { name: 'Fondo común' }).click();
  await page
    .getByTestId('fund-contribute-btn')
    .or(page.getByRole('button', { name: 'Aporte', exact: true }))
    .filter({ visible: true })
    .first()
    .click();
  const contribDialog = page.getByRole('dialog').filter({ hasText: 'Aportar al fondo común' });
  await contribDialog.locator('#fund-contrib-member').selectOption({ label: 'Viajera Upgrade' });
  await contribDialog.locator('#fund-contrib-amount').fill('50');
  await contribDialog.getByTestId('fund-contrib-submit').click();
  await expect(page.getByTestId('fund-available')).toContainText('50,00');

  // 2. Volcar los stores de v6 en memoria, navegar a un documento estático (sin Dexie abierto),
  //    recrear la base `serbaros-traveler` exactamente en v6 (sin `geocodeCache`) y restaurar los registros.
  const snapshot = await page.evaluate(
    () =>
      new Promise<Record<string, unknown[]>>((resolve, reject) => {
        const req = indexedDB.open('serbaros-traveler');
        req.onsuccess = () => {
          const db = req.result;
          const stores = ['profile', 'trips', 'tripPlans', 'commonFunds'];
          const tx = db.transaction(stores, 'readonly');
          const out: Record<string, unknown[]> = {};
          for (const name of stores) {
            const getAll = tx.objectStore(name).getAll();
            getAll.onsuccess = () => {
              out[name] = getAll.result;
            };
          }
          tx.oncomplete = () => {
            db.close();
            resolve(out);
          };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      }),
  );

  // Ir a manifest.webmanifest para cerrar la conexión Dexie de la pestaña antes de borrar la DB.
  await page.goto('/manifest.webmanifest');
  await page.evaluate(async (dump) => {
    await new Promise<void>((resolve, reject) => {
      const del = indexedDB.deleteDatabase('serbaros-traveler');
      del.onsuccess = () => resolve();
      del.onerror = () => reject(del.error);
    });

    await new Promise<void>((resolve, reject) => {
      // Dexie multiplica la versión de esquema por 10 en IndexedDB (v6 => 60, v7 => 70).
      const req = indexedDB.open('serbaros-traveler', 60);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('profile', { keyPath: 'key' });
        const trips = db.createObjectStore('trips', { keyPath: 'id' });
        trips.createIndex('updatedAt', 'updatedAt');
        trips.createIndex('legacyId', 'legacyId');
        db.createObjectStore('tripPlans', { keyPath: 'tripId' });
        const backups = db.createObjectStore('backups', { keyPath: 'id' });
        backups.createIndex('createdAt', 'createdAt');
        backups.createIndex('reason', 'reason');
        const migrations = db.createObjectStore('migrations', { keyPath: 'id' });
        migrations.createIndex('[sourceKey+checksum]', ['sourceKey', 'checksum']);
        migrations.createIndex('appliedAt', 'appliedAt');
        db.createObjectStore('legacyPayloads', { keyPath: 'tripId' });
        db.createObjectStore('meta', { keyPath: 'key' });
        const activity = db.createObjectStore('activity', { keyPath: 'id' });
        activity.createIndex('tripId', 'tripId');
        activity.createIndex('[tripId+at]', ['tripId', 'at']);
        db.createObjectStore('bookingGates', { keyPath: 'tripId' });
        const bookingItems = db.createObjectStore('bookingItems', { keyPath: 'id' });
        bookingItems.createIndex('tripId', 'tripId');
        bookingItems.createIndex('[tripId+sourceKey]', ['tripId', 'sourceKey']);
        const agendaEntries = db.createObjectStore('agendaEntries', { keyPath: 'id' });
        agendaEntries.createIndex('tripId', 'tripId');
        agendaEntries.createIndex('[tripId+date]', ['tripId', 'date']);
        const experiences = db.createObjectStore('experiences', { keyPath: ['tripId', 'itemKey'] });
        experiences.createIndex('tripId', 'tripId');
        const files = db.createObjectStore('files', { keyPath: 'id' });
        files.createIndex('tripId', 'tripId');
        const payments = db.createObjectStore('payments', { keyPath: 'id' });
        payments.createIndex('tripId', 'tripId');
        db.createObjectStore('commonFunds', { keyPath: 'tripId' });
        db.createObjectStore('tripExchangeRates', { keyPath: 'tripId' });
      };
      req.onsuccess = () => {
        const db = req.result;
        const names = Object.keys(dump);
        const tx = db.transaction(names, 'readwrite');
        for (const name of names) {
          const store = tx.objectStore(name);
          for (const rec of dump[name] ?? []) {
            store.put(rec);
          }
        }
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  }, snapshot);

  // 3. Abrir de nuevo la app: TravelerDb actualiza v6 -> v7 conservando los registros.
  await page.goto('/viajes');
  await expect(page.getByRole('heading', { name: 'Viaje Migrado v6', exact: true })).toBeVisible();

  // D-70: en borrador el Balance solo simula; se aprueba la ruta en Reservas antes de aportar.
  await page.goto(`/viajes/${tripId}/reservas`);
  await page
    .getByTestId('booking-gate')
    .getByRole('button', { name: 'Aprobar y empezar a reservar' })
    .click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Aprobar igualmente' }).click();
  await expect(page.getByTestId('bookings-pill')).toContainText('Reservas en curso');
  await page.goto(`/viajes/${tripId}/balance`);
  await page.getByRole('tab', { name: 'Fondo común' }).click();
  await expect(page.getByTestId('fund-available')).toContainText('50,00');

  const dbCheck = await page.evaluate(
    () =>
      new Promise<{ version: number; hasGeocodeCache: boolean }>((resolve, reject) => {
        const req = indexedDB.open('serbaros-traveler');
        req.onsuccess = () => {
          const db = req.result;
          const result = {
            version: db.version,
            hasGeocodeCache: db.objectStoreNames.contains('geocodeCache'),
          };
          db.close();
          resolve(result);
        };
        req.onerror = () => reject(req.error);
      }),
  );
  expect(dbCheck.version).toBeGreaterThanOrEqual(7);
  expect(dbCheck.hasGeocodeCache).toBe(true);
});

test.describe('Service Worker N -> N+1', () => {
  test.use({ serviceWorkers: 'allow' });

  test('TV1-040a: detecta nueva versión del SW y recarga limpiamente con el aviso D-57', async ({
    page,
    context,
  }) => {
    test.setTimeout(60_000);
    let upgradeActive = false;
    let patchedIndexHtml: string | null = null;
    let patchedIndexSha1: string | null = null;

    const sha1Hex = (text: string) =>
      page.evaluate(async (t) => {
        const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(t));
        return Array.from(new Uint8Array(buf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      }, text);

    await context.route('**/index.html*', async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      if (!upgradeActive) {
        await route.fulfill({ response, body });
        return;
      }
      if (!patchedIndexHtml) {
        patchedIndexHtml = `${body}\n<!-- sw-upgrade-n-plus-1 -->\n`;
        patchedIndexSha1 = await sha1Hex(patchedIndexHtml);
      }
      await route.fulfill({ response, body: patchedIndexHtml });
    });

    await context.route('**/ngsw.json*', async (route) => {
      const response = await route.fetch();
      if (!upgradeActive) {
        await route.fulfill({ response });
        return;
      }
      if (!patchedIndexSha1) {
        const idxRes = await context.request.get('/index.html');
        const idxBody = await idxRes.text();
        patchedIndexHtml = `${idxBody}\n<!-- sw-upgrade-n-plus-1 -->\n`;
        patchedIndexSha1 = await sha1Hex(patchedIndexHtml);
      }
      const manifest = (await response.json()) as {
        timestamp: number;
        hashTable: Record<string, string>;
      };
      manifest.timestamp = (manifest.timestamp ?? Date.now()) + 5000;
      manifest.hashTable['/index.html'] = patchedIndexSha1;
      await route.fulfill({
        response,
        body: JSON.stringify(manifest),
        headers: { ...response.headers(), 'content-type': 'application/json' },
      });
    });

    await page.goto('/');
    await waitForSwPrecache(page);
    await startAs(page, 'Viajera SW Upgrade');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
    expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

    // Activar versión N+1 y recargar para que Angular SwUpdate consulte ngsw.json.
    upgradeActive = true;
    await page.reload();

    const banner = page.getByText('Hay una versión nueva disponible.');
    await expect(banner).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: 'Recargar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
  });

  /**
   * Regresión de production (10-dic-2026): con `lazy-chunks` en `installMode: "lazy"`, la versión
   * cacheada solo guardaba los chunks ya visitados. Tras un despliegue, el servidor ya no tiene los
   * chunks viejos (404) y la primera carga quedaba en blanco con NG0750. Cada versión debe guardar
   * todos sus chunks al instalarse.
   */
  test('TV1-040a: tras un despliegue, la versión cacheada abre pantallas no visitadas sin red', async ({
    page,
    context,
  }) => {
    test.setTimeout(60_000);
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    // La versión instalada guarda todos los chunks que declara su manifiesto (con `lazy` solo
    // guardaba los visitados y esta espera no terminaba).
    await page.goto('/');
    await waitForSwPrecache(page);
    await startAs(page, 'Viajera Chunks');

    // «Despliegue»: el servidor ya no sirve los chunks de esta versión.
    await context.route('**/chunk-*', (route) => route.fulfill({ status: 404, body: '' }));

    for (const [path, heading] of [
      ['/finanzas', 'Finanzas'],
      ['/estadisticas', 'Estadísticas'],
      ['/perfil', 'Mi perfil'],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    }
    expect(pageErrors).toEqual([]);
  });
});

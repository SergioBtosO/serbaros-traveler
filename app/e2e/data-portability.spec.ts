import { expect, test, type Page } from '@playwright/test';
import multitripV4 from '../../docs/testing/fixtures/legacy/localstorage-multitrip-v4.json';
import profileV1 from '../../docs/testing/fixtures/legacy/localstorage-profile-v1.json';

/**
 * E2E de datos de la versión anterior y respaldo (D-30, TV1-024, D-26). El `localStorage` se siembra
 * con los fixtures sintéticos (sin PII real). La migración es manual: el aviso exporta las claves tal
 * cual o «empieza de cero», y la carga se hace importando el archivo en /respaldo.
 */

const LEGACY: Record<string, string> = {
  serbaros_tracker_multitrip_v4: JSON.stringify(multitripV4),
  serbaros_traveler_profile_v1: JSON.stringify(profileV1),
};
const TITLES = multitripV4.trips.map((t) => t.tripMeta.title);

/** Siembra las claves legacy antes de que arranque la app (una sola vez por sesión de test). */
async function seedLegacy(page: Page, extra: Record<string, string> = {}) {
  const values = { ...LEGACY, ...extra };
  await page.addInitScript((entries) => {
    if (sessionStorage.getItem('__e2e_legacy_seeded')) return;
    sessionStorage.setItem('__e2e_legacy_seeded', '1');
    for (const [key, value] of Object.entries(entries)) {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
    }
  }, values);
}

const readLegacy = (page: Page) =>
  page.evaluate(
    (keys) => Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)])),
    Object.keys(LEGACY),
  );

const notice = (page: Page) => page.getByTestId('legacy-data-notice');

async function startAs(page: Page, name: string) {
  await page.goto('/');
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill(name);
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
}

/** Pulsa el botón de confirmar del diálogo abierto (tr-confirm-dialog). */
const confirmDialog = (page: Page) => page.getByTestId('confirm-dialog-ok').click();

async function importFile(page: Page, path: string) {
  await page.goto('/respaldo');
  await page.getByLabel('Archivo JSON (máximo 50 MB)').setInputFiles(path);
  await expect(page.getByTestId('import-preview')).toBeVisible();
  await page.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect(page.getByText(/Importación completada/)).toBeVisible();
}

test('con claves legacy sale el aviso; «Exportar mis datos» descarga el JSON tras el aviso de PII', async ({
  page,
}) => {
  await seedLegacy(page);
  await page.goto('/');
  await expect(notice(page)).toBeVisible();
  await expect(notice(page)).toContainText('Hemos encontrado datos de la versión anterior');
  await expect(notice(page)).toContainText('sergio.barrientos@serbaros.com');

  await notice(page).getByRole('button', { name: 'Exportar mis datos' }).click();
  await expect(page.getByText('Este archivo contiene datos personales')).toBeVisible();
  const download = page.waitForEvent('download');
  await confirmDialog(page);
  const file = await download;
  expect(file.suggestedFilename()).toMatch(
    /^traveler-datos-version-anterior-\d{4}-\d{2}-\d{2}\.json$/,
  );
  // Exportar no toca las claves legacy.
  expect(await readLegacy(page)).toEqual(LEGACY);
});

test('«Empezar de cero» cierra el aviso tras confirmar, para siempre, sin tocar localStorage', async ({
  page,
}) => {
  await seedLegacy(page);
  await page.goto('/');
  await expect(notice(page)).toBeVisible();
  await notice(page).getByRole('button', { name: 'Empezar de cero' }).click();
  await expect(page.getByRole('heading', { name: '¿Empezar de cero?' })).toBeVisible();
  await confirmDialog(page);
  await expect(notice(page)).toBeHidden();
  expect(await readLegacy(page)).toEqual(LEGACY);

  await page.reload();
  await startAs(page, 'Viajera E2E');
  await expect(notice(page)).toBeHidden();
  // V1 empieza vacío, y los datos antiguos se pueden seguir exportando desde /respaldo.
  await page.goto('/respaldo');
  await expect(page.getByTestId('legacy-data-card')).toBeVisible();
  expect(await readLegacy(page)).toEqual(LEGACY);
});

test('importar el archivo exportado en /respaldo carga los viajes sin sobrescribir por título', async ({
  page,
}) => {
  await seedLegacy(page);
  await page.goto('/');
  await notice(page).getByRole('button', { name: 'Exportar mis datos' }).click();
  const download = page.waitForEvent('download');
  await confirmDialog(page);
  const dumpPath = await (await download).path();

  await startAs(page, 'Viajera E2E');
  await importFile(page, dumpPath);
  await page.goto('/viajes');
  for (const title of TITLES) {
    await expect(page.getByRole('heading', { name: title, exact: true })).toHaveCount(1);
  }
  // Importar otra vez el mismo archivo entra como copia: nunca sobrescribe por título.
  await importFile(page, dumpPath);
  await page.goto('/viajes');
  for (const title of TITLES) {
    await expect(page.getByRole('heading', { name: title, exact: true })).toHaveCount(2);
  }
  expect(await readLegacy(page)).toEqual(LEGACY);
});

test('round-trip: respaldo completo → borrar todo → importar el respaldo restaura los viajes', async ({
  page,
}) => {
  await seedLegacy(page);
  await page.goto('/');
  await notice(page).getByRole('button', { name: 'Empezar de cero' }).click();
  await confirmDialog(page);
  await startAs(page, 'Viajera E2E');

  // Carga los viajes legacy con el volcado (exportado desde /respaldo, que sigue disponible).
  await page.goto('/respaldo');
  await page.getByRole('button', { name: 'Exportar datos de la versión anterior' }).click();
  const dump = page.waitForEvent('download');
  await confirmDialog(page);
  await importFile(page, await (await dump).path());

  // Respaldo completo (con PII y adjuntos) y borrar todo (D-26, con confirmación).
  await page.goto('/respaldo');
  const backup = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar respaldo completo' }).click();
  const backupPath = await (await backup).path();
  await page.getByRole('button', { name: 'Borrar todos los datos' }).click();
  await confirmDialog(page);
  await expect(page).toHaveURL(/\/bienvenida$/);
  // Las claves legacy no se tocan (D-26) y, sin datos en IndexedDB, el aviso vuelve a salir.
  expect(await readLegacy(page)).toEqual(LEGACY);
  await expect(notice(page)).toBeVisible();

  await startAs(page, 'Viajera E2E');
  await importFile(page, backupPath);
  await page.goto('/viajes');
  for (const title of TITLES) {
    await expect(page.getByRole('heading', { name: title, exact: true })).toHaveCount(1);
  }
});

test('D-37: exportar → confirmar borrado → solo borra v4/v3/v2 y el aviso legacy desaparece', async ({
  page,
}) => {
  await seedLegacy(page, {
    geotracker_saved_map_v3: '{"pinnedCities":[]}',
    geotracker_saved_map_v2: '{"pinnedCities":[]}',
    serbaros_traveler_theme_v1: 'obsidian',
  });
  await page.goto('/');
  await expect(notice(page)).toBeVisible();
  await expect(
    notice(page).getByRole('button', { name: 'Borrar datos de la versión anterior' }),
  ).toBeHidden();

  await notice(page).getByRole('button', { name: 'Exportar mis datos' }).click();
  const download = page.waitForEvent('download');
  await confirmDialog(page);
  await download;

  await notice(page).getByRole('button', { name: 'Borrar datos de la versión anterior' }).click();
  await expect(
    page.getByRole('heading', { name: '¿Borrar los datos de la versión anterior?' }),
  ).toBeVisible();
  await confirmDialog(page);
  await expect(notice(page)).toBeHidden();

  const after = await page.evaluate(() => ({
    v4: localStorage.getItem('serbaros_tracker_multitrip_v4'),
    v3: localStorage.getItem('geotracker_saved_map_v3'),
    v2: localStorage.getItem('geotracker_saved_map_v2'),
    profile: localStorage.getItem('serbaros_traveler_profile_v1'),
    theme: localStorage.getItem('serbaros_traveler_theme_v1'),
  }));
  expect(after.v4).toBeNull();
  expect(after.v3).toBeNull();
  expect(after.v2).toBeNull();
  expect(after.profile).toBe(LEGACY['serbaros_traveler_profile_v1']);
  expect(after.theme).toBe('obsidian');

  await page.reload();
  await expect(notice(page)).toBeHidden();
});

test('O2: al cerrar los diálogos de /respaldo el foco vuelve al botón que los abrió', async ({
  page,
}) => {
  await seedLegacy(page);
  await startAs(page, 'Viajera E2E');
  await page.goto('/respaldo');

  const alert = page.getByRole('alertdialog');

  // 1. Exportar datos de la versión anterior: cancelar, Escape y confirmar conservan el botón en el DOM.
  const exportLegacyBtn = page.getByRole('button', {
    name: 'Exportar datos de la versión anterior',
  });
  await exportLegacyBtn.click();
  await expect(alert).toBeVisible();
  await alert.getByRole('button', { name: 'Cancelar' }).click();
  await expect(alert).toHaveCount(0);
  await expect(exportLegacyBtn).toBeFocused();

  await exportLegacyBtn.click();
  await expect(alert).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(alert).toHaveCount(0);
  await expect(exportLegacyBtn).toBeFocused();

  const dumpPromise = page.waitForEvent('download');
  await exportLegacyBtn.click();
  await confirmDialog(page);
  const dumpPath = (await (await dumpPromise).path())!;
  await expect(alert).toHaveCount(0);
  await expect(exportLegacyBtn).toBeFocused();

  // 2. Borrar datos de la versión anterior (visible tras exportar): cancelar y Escape.
  const eraseLegacyBtn = page.getByRole('button', { name: 'Borrar datos de la versión anterior' });
  await eraseLegacyBtn.click();
  await expect(alert).toBeVisible();
  await alert.getByRole('button', { name: 'Cancelar' }).click();
  await expect(alert).toHaveCount(0);
  await expect(eraseLegacyBtn).toBeFocused();

  await eraseLegacyBtn.click();
  await expect(alert).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(alert).toHaveCount(0);
  await expect(eraseLegacyBtn).toBeFocused();

  // 3. Reemplazar al importar: primero cargamos como copia para que exista al menos un viaje y se ofrezca replace-all.
  const fileInput = page.getByLabel('Archivo JSON (máximo 50 MB)');
  await fileInput.setInputFiles(dumpPath);
  await expect(page.getByTestId('import-preview')).toBeVisible();
  const importBtn = page.getByRole('button', { name: 'Importar', exact: true });
  await importBtn.click();
  await expect(page.getByText(/Importación completada/)).toBeVisible();

  await fileInput.setInputFiles(dumpPath);
  await expect(page.getByTestId('import-preview')).toBeVisible();
  await page.getByLabel('Reemplazar todos mis viajes por los del respaldo').check();
  await importBtn.click();
  await expect(alert).toBeVisible();
  await alert.getByRole('button', { name: 'Cancelar' }).click();
  await expect(alert).toHaveCount(0);
  await expect(importBtn).toBeFocused();

  await importBtn.click();
  await expect(alert).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(alert).toHaveCount(0);
  await expect(importBtn).toBeFocused();

  // Confirmar reemplazar para generar un respaldo «Antes de importar» en la lista.
  await importBtn.click();
  await confirmDialog(page);
  await expect(alert).toHaveCount(0);
  await expect(page.getByText(/Importación completada/)).toBeVisible();

  // 4. Restaurar respaldo local: cancelar, Escape y confirmar devuelven el foco al botón «Restaurar».
  const preImportRow = page
    .getByRole('list', { name: 'Respaldos locales' })
    .getByRole('listitem')
    .filter({ hasText: 'Antes de importar' })
    .first();
  const restoreBtn = preImportRow.getByRole('button', { name: 'Restaurar' });
  await restoreBtn.click();
  await expect(alert).toBeVisible();
  await alert.getByRole('button', { name: 'Cancelar' }).click();
  await expect(alert).toHaveCount(0);
  await expect(restoreBtn).toBeFocused();

  await restoreBtn.click();
  await expect(alert).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(alert).toHaveCount(0);
  await expect(restoreBtn).toBeFocused();

  await restoreBtn.click();
  await confirmDialog(page);
  await expect(alert).toHaveCount(0);
  await expect(page.getByText(/Respaldo restaurado:/)).toBeVisible();
  await expect(restoreBtn).toBeFocused();

  // 5. Borrar todos los datos: cancelar y Escape devuelven el foco al botón que abrió el diálogo.
  const eraseAllBtn = page.getByRole('button', { name: 'Borrar todos los datos' });
  await eraseAllBtn.click();
  await expect(alert).toBeVisible();
  await alert.getByRole('button', { name: 'Cancelar' }).click();
  await expect(alert).toHaveCount(0);
  await expect(eraseAllBtn).toBeFocused();

  await eraseAllBtn.click();
  await expect(alert).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(alert).toHaveCount(0);
  await expect(eraseAllBtn).toBeFocused();
});

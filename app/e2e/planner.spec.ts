import { expect, test, type Page } from '@playwright/test';

/**
 * E2E del mapa del Planificador (TV1-025, TV1-026): atlas autoalojado, proyecciones, zoom, giro del
 * globo con ratón y con el dedo, y desmontaje al cambiar de fase. Corre con la CSP de ADR-016 y
 * comprueba que el mapa no pide nada fuera del origen (ADR-004 S2, ADR-008). Sin PII real.
 */

/** Errores de consola (incluidas las violaciones de CSP) y peticiones fuera del origen. */
function watch(page: Page, origin: string) {
  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['data:', 'blob:'].includes(url.protocol) && url.origin !== origin)
      problems.push(`petición externa: ${request.url()}`);
  });
  return problems;
}

async function startAs(page: Page, name: string) {
  await page.goto('/');
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill(name);
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
}

const modal = (page: Page) =>
  page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });

/** Crea un viaje sin fechas (D-36) y espera al Planificador, donde se abre el viaje nuevo. */
async function openPlannerOfNewTrip(page: Page, title: string) {
  await page.goto('/viajes');
  await page.getByRole('main').getByRole('button', { name: 'Nuevo viaje', exact: true }).click();
  await modal(page).getByLabel('Título del viaje').fill(title);
  await modal(page).getByRole('button', { name: 'Iniciar viaje' }).click();
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
}

const worldMap = (page: Page) => page.getByTestId('world-map');
const country = (page: Page, key: string) => worldMap(page).locator(`[data-country="${key}"]`);
const countriesLayer = (page: Page) => worldMap(page).locator('.tr-map-countries');
const phase = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Fases del viaje' }).getByRole('link', { name });

/** Arrastra en horizontal por el centro del mapa, con ratón o con el dedo (CDP). */
async function dragAcross(page: Page, touch: boolean) {
  const box = await worldMap(page).boundingBox();
  if (!box) throw new Error('El mapa no tiene tamaño');
  const y = box.y + box.height / 2;
  const from = box.x + box.width * 0.4;
  const to = box.x + box.width * 0.6;
  if (!touch) {
    await page.mouse.move(from, y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(from + ((to - from) * i) / 8, y);
    await page.mouse.up();
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  const point = (x: number) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(from) });
  for (let i = 1; i <= 8; i++)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: point(from + ((to - from) * i) / 8),
    });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

test('el Planificador muestra el mapa del mundo autoalojado, sin peticiones externas', async ({
  page,
  baseURL,
}) => {
  const problems = watch(page, new URL(baseURL ?? '').origin);
  await startAs(page, 'Viajero Mapa');
  await openPlannerOfNewTrip(page, 'Ruta de prueba por el mapa');

  await expect(worldMap(page)).toHaveAttribute('aria-busy', 'false');
  // world-atlas 110m: 177 países (ADR-004 S1).
  await expect(worldMap(page).locator('[data-country]')).toHaveCount(177);
  await expect(country(page, '724')).toHaveAttribute('d', /^M/);
  await expect(page.getByRole('button', { name: 'Natural Earth' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // Sin desbordamiento horizontal: en móvil, las fases del viaje caben en cuatro columnas.
  const width = page.viewportSize()?.width ?? 0;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
  expect(problems).toEqual([]);
});

test('proyecciones y zoom: acercar, alejar y restablecer, con los límites en los botones', async ({
  page,
  baseURL,
}) => {
  const problems = watch(page, new URL(baseURL ?? '').origin);
  await startAs(page, 'Viajero Zoom');
  await openPlannerOfNewTrip(page, 'Zoom de prueba');
  await expect(worldMap(page)).toHaveAttribute('aria-busy', 'false');

  const zoomOut = page.getByRole('button', { name: 'Alejar mapa' });
  await expect(zoomOut).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('button', { name: 'Acercar mapa' }).click();
  await expect(countriesLayer(page)).toHaveAttribute('transform', /scale\(1\.5\)/);
  await expect(zoomOut).not.toHaveAttribute('aria-disabled', 'true');

  await page.getByRole('button', { name: 'Restablecer vista del mapa' }).click();
  await expect(countriesLayer(page)).toHaveAttribute('transform', /scale\(1\)/);
  await expect(zoomOut).toHaveAttribute('aria-disabled', 'true');

  const spain = await country(page, '724').getAttribute('d');
  await page.getByRole('button', { name: 'Mercator' }).click();
  await expect(worldMap(page)).toHaveAttribute('data-projection', 'mercator');
  await expect(page.getByRole('button', { name: 'Mercator' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(country(page, '724')).not.toHaveAttribute('d', spain ?? '');
  expect(problems).toEqual([]);
});

test('el globo gira al arrastrarlo (ratón en escritorio, dedo en móvil)', async ({
  page,
  baseURL,
}, testInfo) => {
  const problems = watch(page, new URL(baseURL ?? '').origin);
  await startAs(page, 'Viajero Globo');
  await openPlannerOfNewTrip(page, 'Globo de prueba');
  await expect(worldMap(page)).toHaveAttribute('aria-busy', 'false');

  await page.getByRole('button', { name: 'Globo 3D' }).click();
  await expect(worldMap(page)).toHaveAttribute('data-projection', 'orthographic');
  // En el globo, el zoom cambia la proyección, no transforma las capas.
  await expect(countriesLayer(page)).not.toHaveAttribute('transform', /.*/);
  const before = await country(page, '724').getAttribute('d');

  await dragAcross(page, testInfo.project.name === 'movil');
  await expect(country(page, '724')).not.toHaveAttribute('d', before ?? '');
  expect(problems).toEqual([]);
});

test('al cambiar de fase el mapa se desmonta, y al volver se monta de nuevo sin errores', async ({
  page,
  baseURL,
}) => {
  const problems = watch(page, new URL(baseURL ?? '').origin);
  await startAs(page, 'Viajero Fases');
  await openPlannerOfNewTrip(page, 'Fases de prueba');
  await expect(worldMap(page).locator('[data-country]')).toHaveCount(177);

  for (let i = 0; i < 3; i++) {
    await phase(page, 'Reservas').click();
    await expect(worldMap(page)).toHaveCount(0);
    await phase(page, 'Planificador').click();
    await expect(worldMap(page).locator('[data-country]')).toHaveCount(177);
  }
  expect(problems).toEqual([]);
});

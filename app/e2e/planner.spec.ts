import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { submitTripModal } from './trip-modal';

/**
 * E2E del mapa del Planificador (TV1-025, TV1-026): atlas autoalojado, proyecciones, zoom, giro del
 * globo con ratón y con el dedo, y desmontaje al cambiar de fase. Corre con la CSP de ADR-016 y
 * comprueba que el mapa no pide nada fuera del origen (ADR-004 S2, ADR-008). Sin PII real.
 */

/** Errores de consola (incluidas las violaciones de CSP) y peticiones fuera del origen. */
function watch(page: Page, origin: string, allowed: readonly string[] = []) {
  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      !['data:', 'blob:'].includes(url.protocol) &&
      url.origin !== origin &&
      !allowed.includes(url.origin)
    )
      problems.push(`petición externa: ${request.url()}`);
  });
  return problems;
}

async function startAs(page: Page, name: string) {
  await page.goto('/');
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill(name);
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
}

const modal = (page: Page) =>
  page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });

/** Crea un viaje sin fechas (D-36) y espera al Planificador, donde se abre el viaje nuevo. */
async function openPlannerOfNewTrip(page: Page, title: string) {
  await page.goto('/viajes');
  await page
    .getByRole('button', { name: 'Nuevo viaje', exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await modal(page).getByLabel('Título del viaje').fill(title);
  await submitTripModal(modal(page), 'Iniciar viaje');
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
}

const openPlannerMap = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Secciones del Planificador' })
    .getByRole('link', { name: 'Mapa' })
    .click();
const openPlannerStops = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Secciones del Planificador' })
    .getByRole('link', { name: 'Rutas' })
    .click();

const worldMap = (page: Page) => page.getByTestId('world-map');
const country = (page: Page, key: string) => worldMap(page).locator(`[data-country="${key}"]`);
const countriesLayer = (page: Page) => worldMap(page).locator('.tr-map-countries');
const phase = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Fases del viaje' })
    .getByRole('link', { name })
    .filter({ visible: true })
    .first();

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
  await openPlannerMap(page);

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
  await openPlannerMap(page);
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
  await openPlannerMap(page);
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
  test.setTimeout(60_000);
  const problems = watch(page, new URL(baseURL ?? '').origin);
  await startAs(page, 'Viajero Fases');
  await openPlannerOfNewTrip(page, 'Fases de prueba');
  await openPlannerMap(page);
  await expect(worldMap(page).locator('[data-country]')).toHaveCount(177);

  for (let i = 0; i < 3; i++) {
    await phase(page, 'Reservas').click();
    await expect(worldMap(page)).toHaveCount(0);
    await phase(page, 'Planificador').click();
    await openPlannerMap(page);
    await expect(worldMap(page).locator('[data-country]')).toHaveCount(177);
  }
  expect(problems).toEqual([]);
});

test('TV1-027 (D-68): pintar países desde el mapa y desde la lista, con tooltip, y se conservan al recargar', async ({
  page,
  baseURL,
}, testInfo) => {
  const problems = watch(page, new URL(baseURL ?? '').origin);
  await startAs(page, 'Viajero Pintor');
  await openPlannerOfNewTrip(page, 'Países de prueba');
  await openPlannerMap(page);
  await expect(worldMap(page).locator('[data-country]')).toHaveCount(177);
  const list = page.getByTestId('country-list');
  const status = page.getByTestId('planner-status');
  const toggleList = page.getByTestId('toggle-country-list');
  const chooseBrush = async (label: string) => {
    await page.getByTestId('brush-palette-trigger').click();
    await page.getByRole('menuitem', { name: label }).click();
  };

  // Desde el mapa: Brasil, con el pincel por defecto (Visitado).
  await country(page, '076').click();
  await expect(status).toHaveText('Brasil pintado como Visitado');
  await expect(country(page, '076')).toHaveClass(/is-painted/);
  await expect(country(page, '076')).toHaveCSS('fill', 'rgb(16, 185, 129)');
  if (testInfo.project.name === 'escritorio') {
    // El tooltip solo existe con ratón: nombre en español y estado.
    await country(page, '076').hover();
    await expect(page.getByTestId('map-tooltip')).toContainText('Brasil');
    await expect(page.getByTestId('map-tooltip')).toContainText('Visitado');
  }

  // Desde la lista (vía de teclado), con otro pincel y buscando sin tilde.
  await chooseBrush('Favorito');
  await expect(toggleList).toHaveAttribute('aria-expanded', 'false');
  await toggleList.click();
  await expect(toggleList).toHaveAttribute('aria-expanded', 'true');
  await page.getByLabel('Buscar país').fill('japon');
  const japan = list.getByRole('button', { name: /Japón/ });
  await japan.focus();
  await page.keyboard.press('Enter');
  await expect(status).toHaveText('Japón pintado como Favorito');
  await expect(country(page, '392')).toHaveCSS('fill', 'rgb(244, 63, 94)');
  await expect(page.getByTestId('country-stats')).toContainText('2 de 177 países');

  // Se guardan en el plan del viaje (IndexedDB): siguen al recargar.
  await page.reload();
  await expect(worldMap(page).locator('[data-country]')).toHaveCount(177);
  await expect(country(page, '076')).toHaveClass(/is-painted/);
  await expect(country(page, '392')).toHaveClass(/is-painted/);
  await expect(toggleList).toContainText('Países (2)');
  await toggleList.click();
  await page.getByRole('button', { name: /^Pintados/ }).click();
  await expect(list.getByRole('button')).toHaveText([/Brasil\s+Visitado/, /Japón\s+Favorito/]);

  // Mismo color sobre un país pintado: se desmarca (RN-31).
  await chooseBrush('Visitado');
  await list.getByRole('button', { name: /Brasil/ }).click();
  await expect(status).toHaveText('Brasil desmarcado');
  await expect(country(page, '076')).not.toHaveClass(/is-painted/);
  expect(problems).toEqual([]);
});
test('D-67 (P05): Estadísticas vacía y con un país pintado en un viaje planificado', async ({
  page,
  baseURL,
}) => {
  const problems = watch(page, new URL(baseURL ?? '').origin);
  await startAs(page, 'Viajera Estadística');

  // Sin viajes: estado vacío.
  await page.goto('/estadisticas');
  await expect(page.getByRole('group', { name: 'Filtrar países' })).toContainText('Todos (0)');
  await expect(
    page.getByText('No hay países registrados en esta categoría todavía.'),
  ).toBeVisible();

  // Un viaje sin fechas (planificado) con Brasil pintado: «Por visitar».
  await openPlannerOfNewTrip(page, 'Viaje a Brasil');
  await openPlannerMap(page);
  await expect(worldMap(page).locator('[data-country]')).toHaveCount(177);
  await country(page, '076').click();
  await expect(page.getByTestId('planner-status')).toHaveText('Brasil pintado como Visitado');

  await page.goto('/estadisticas');
  const filters = page.getByRole('group', { name: 'Filtrar países' });
  await expect(filters).toContainText('Todos (1)');
  await expect(filters).toContainText('Visitados (0)');
  await expect(filters).toContainText('Por visitar (1)');
  await expect(page.getByTestId('stats-country-list')).toContainText(/Brasil\s*·\s*Por visitar/);
  await filters.getByRole('button', { name: /^Visitados/ }).click();
  await expect(page.getByTestId('stats-country-list')).toHaveCount(0);
  expect(problems).toEqual([]);
});
const NOMINATIM = 'https://nominatim.openstreetmap.org';

test('TV1-027: añadir ciudades de la lista rápida y del mundo, con pines, reordenar, noches y quitar', async ({
  page,
  baseURL,
}) => {
  // Nominatim se intercepta: el E2E no depende de la red ni manda tráfico a OSMF (ADR-015).
  const nominatim: string[] = [];
  await page.route(`${NOMINATIM}/search**`, (route) => {
    nominatim.push(route.request().url());
    return route.fulfill({
      json: [
        {
          lat: '-12.0464',
          lon: '-77.0428',
          name: 'Lima',
          address: { city: 'Lima', country: 'Perú' },
        },
      ],
    });
  });
  const problems = watch(page, new URL(baseURL ?? '').origin, [NOMINATIM]);
  await startAs(page, 'Viajero Rutas');
  await openPlannerOfNewTrip(page, 'Ciudades de prueba');
  const status = page.getByTestId('planner-status');
  const search = page.getByLabel('Buscar ciudad');

  // Lista rápida, sin red: Madrid.
  await search.fill('madr');
  await page
    .getByTestId('city-results')
    .getByRole('button', { name: /Madrid/ })
    .click();
  await expect(status).toHaveText('Madrid añadida (Parada #1)');
  await openPlannerMap(page);
  await expect(worldMap(page).locator('[data-stop]')).toHaveCount(1);
  await openPlannerStops(page);
  expect(nominatim).toEqual([]);

  // Todo el mundo, con «Buscar»: Lima, con la atribución de OpenStreetMap.
  await search.fill('Lima');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  const results = page.getByTestId('city-results');
  await expect(results).toContainText('colaboradores de OpenStreetMap');
  await results.getByRole('button', { name: /Lima/ }).click();
  await expect(status).toHaveText('Lima añadida (Parada #2)');
  expect(nominatim).toHaveLength(1);
  expect(new URL(nominatim[0]).searchParams.get('accept-language')).toBe('es');
  await openPlannerMap(page);
  await expect(worldMap(page).locator('[data-stop]')).toHaveCount(2);
  await openPlannerStops(page);

  // Reordenar y noches; se guardan en el plan y siguen al recargar.
  const stopItems = page
    .getByTestId('stop-list')
    .locator('> li')
    .filter({ has: page.getByLabel(/Noches en/) });
  await page.getByRole('button', { name: 'Subir Lima' }).click();
  await expect(stopItems).toHaveText([/Lima/, /Madrid/]);
  await page.getByLabel('Noches en Madrid').fill('5');
  await page.getByLabel('Noches en Madrid').press('Tab');
  await expect(status).toHaveText('Madrid: 5 noches');
  await page.reload();
  await expect(stopItems).toHaveText([/Lima/, /Madrid/]);
  await expect(page.getByLabel('Noches en Madrid')).toHaveValue('5');

  await page.getByRole('button', { name: 'Quitar Lima' }).click();
  await expect(status).toHaveText('Lima eliminada');
  await expect(stopItems).toHaveText([/Madrid/]);
  await openPlannerMap(page);
  await expect(worldMap(page).locator('[data-stop]')).toHaveCount(1);
  expect(problems).toEqual([]);
});

test('TV1-028: rutas alternativas, transporte por tramo y tramos cortados, y se conservan al recargar', async ({
  page,
  baseURL,
}) => {
  const problems = watch(page, new URL(baseURL ?? '').origin);
  await startAs(page, 'Viajero Rutas Alternativas');
  await openPlannerOfNewTrip(page, 'Rutas alternativas de prueba');
  const status = page.getByTestId('planner-status');
  const tabs = page.getByRole('tablist', { name: 'Rutas del viaje' }).getByRole('tab');
  const stops = page.getByTestId('stop-list').locator('li');
  const addPopular = async (query: string, name: string) => {
    await page.getByLabel('Buscar ciudad').fill(query);
    await page
      .getByTestId('city-results')
      .getByRole('button', { name: new RegExp(name) })
      .first()
      .click();
    await expect(status).toContainText(`${name} añadida`);
  };

  // Ruta 1: Madrid → Valencia (a menos de 450 km: tren por defecto).
  await addPopular('madr', 'Madrid');
  await addPopular('valen', 'Valencia');
  await expect(stops.nth(1).getByTestId('leg-summary')).toContainText(/Tren · \d+ km/);
  await expect(tabs).toHaveText([/Ruta de agenda:\s*Ruta 1/]);

  // Auto en el tramo y luego cortarlo: no cuenta en los km de la ruta (RN-29).
  const leg = stops.nth(1);
  await leg.getByRole('button', { name: /Transporte de Madrid a Valencia/ }).click();
  await leg.getByRole('button', { name: 'Auto', exact: true }).click();
  await expect(status).toHaveText('Tramo a Valencia: Auto');
  await leg.getByRole('button', { name: 'Cortar el tramo a Valencia' }).click();
  await expect(leg).toContainText('Tramo cortado');
  await expect(page.getByTestId('route-summary')).toContainText('· 0 km');

  // Duplicar y crear una vacía: 3 de 3, y la vacía se edita.
  await page.getByRole('button', { name: 'Añadir ruta' }).click();
  await page.getByRole('menuitem', { name: 'Duplicar ruta actual' }).click();
  await expect(status).toHaveText('Creada «Ruta 1 (copia)» a partir de «Ruta 1»');
  await page.getByRole('button', { name: 'Añadir ruta' }).click();
  await page.getByRole('menuitem', { name: 'Nueva ruta vacía' }).click();
  await expect(tabs).toHaveCount(3);
  await expect(page.getByTestId('add-route-btn')).toHaveCount(0);
  await expect(stops).toHaveCount(0);
  await page.getByTestId('route-actions-btn').click();
  await page.getByRole('menuitem', { name: 'Renombrar ruta' }).click();
  await page.getByLabel('Nombre de la ruta').fill('Plan B');
  await page.getByLabel('Nombre de la ruta').press('Enter');
  await expect(tabs.nth(2)).toContainText('Plan B');
  await page.getByTestId('route-actions-btn').click();
  await page.getByRole('menuitem', { name: 'Usar para la Agenda' }).click();
  await expect(tabs.nth(2)).toContainText('Ruta de agenda');

  // Se guarda: al recargar siguen las 3 rutas, la de edición y la de agenda.
  await page.reload();
  await expect(tabs).toHaveCount(3);
  await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.nth(2)).toContainText('Ruta de agenda');
  await tabs.first().click();
  await expect(stops).toHaveCount(3);
  await expect(stops.nth(1)).toContainText('Tramo cortado');

  // Eliminar la ruta de agenda pide confirmación; la agenda pasa a la primera (RN-25).
  await tabs.nth(2).click();
  await page.getByTestId('route-actions-btn').click();
  await page.getByRole('menuitem', { name: 'Eliminar ruta' }).click();
  const dialog = page.getByRole('alertdialog').filter({ hasText: '¿Eliminar «Plan B»?' });
  await expect(dialog).toContainText('Es la ruta usada en Reservas, Agenda y Balance');
  await dialog.getByRole('button', { name: 'Eliminar ruta' }).click();
  await expect(tabs).toHaveCount(2);
  await expect(tabs.first()).toContainText('Ruta de agenda');
  expect(problems).toEqual([]);
});

test('TV1-028: líneas de ruta en el mapa, «Ver ruta» y «Ajustar línea», y se conservan al recargar', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(60_000);
  const problems = watch(page, new URL(baseURL ?? '').origin);
  await startAs(page, 'Viajero Líneas');
  await openPlannerOfNewTrip(page, 'Líneas de prueba');
  const status = page.getByTestId('planner-status');
  for (const [query, name] of [
    ['madr', 'Madrid'],
    ['valen', 'Valencia'],
    ['bogot', 'Bogotá'],
  ]) {
    await page.getByLabel('Buscar ciudad').fill(query);
    await page
      .getByTestId('city-results')
      .getByRole('button', { name: new RegExp(name) })
      .first()
      .click();
    await expect(status).toContainText(`${name} añadida`);
  }
  await openPlannerMap(page);
  const routes = worldMap(page).locator('[data-leg]');
  await expect(routes).toHaveCount(2);
  await expect(worldMap(page).locator('.tr-map-route-arrow')).toHaveCount(2);
  await expect(routes.first()).toHaveAttribute('d', /Q/);

  // Un tramo cortado no se dibuja (RN-29).
  await openPlannerStops(page);
  await page.getByRole('button', { name: /Transporte de Valencia a Bogotá/ }).click();
  await page.getByRole('button', { name: 'Cortar el tramo a Bogotá' }).click();
  await openPlannerMap(page);
  await expect(routes).toHaveCount(1);

  // «Ajustar línea»: recta y sin flechas; se guarda en el plan.
  await openPlannerStops(page);
  await page.getByRole('button', { name: 'Ajustar línea' }).click();
  await page.getByLabel('Trazado').selectOption('straight');
  await page.getByLabel('Flechas de dirección').uncheck();
  await openPlannerMap(page);
  await expect(routes.first()).toHaveAttribute('d', /^M[^Q]+L/);
  await expect(worldMap(page).locator('.tr-map-route-arrow')).toHaveCount(0);

  // «Ver ruta» apagado: sin líneas.
  await openPlannerStops(page);
  await page.getByLabel('Ver ruta').uncheck();
  await openPlannerMap(page);
  await expect(routes).toHaveCount(0);

  await page.reload();
  await expect(worldMap(page).locator('[data-stop]')).toHaveCount(3);
  await expect(routes).toHaveCount(0);
  await openPlannerStops(page);
  await page.getByLabel('Ver ruta').check();
  await openPlannerMap(page);
  await expect(routes).toHaveCount(1);
  await expect(routes.first()).toHaveAttribute('d', /^M[^Q]+L/);
  await expect(worldMap(page).locator('.tr-map-route-arrow')).toHaveCount(0);

  // En el globo, las líneas son geodésicas.
  await page.getByRole('button', { name: 'Globo 3D' }).click();
  await expect(worldMap(page)).toHaveAttribute('data-projection', 'orthographic');
  await expect(routes.first()).toHaveAttribute('d', /^M/);
  expect(problems).toEqual([]);
});

/** Escala actual de la capa de países en las proyecciones planas (`scale(k)` del zoom). */
async function layerScale(page: Page): Promise<number> {
  const transform = (await countriesLayer(page).getAttribute('transform')) ?? '';
  return Number(/scale\(([\d.]+)\)/.exec(transform)?.[1] ?? 1);
}

/** Pellizco con dos dedos por el centro del mapa (CDP): separa los dedos si `out`, o los junta. */
async function pinch(page: Page, out: boolean) {
  const box = await worldMap(page).boundingBox();
  if (!box) throw new Error('El mapa no tiene tamaño');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const [from, to] = out ? [30, 120] : [120, 30];
  const points = (d: number) => [
    { x: cx - d, y: cy, id: 1 },
    { x: cx + d, y: cy, id: 2 },
  ];
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(from) });
  for (let i = 1; i <= 10; i++)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: points(from + ((to - from) * i) / 10),
    });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

test('S8 (ADR-004): pellizcar con dos dedos acerca y aleja el mapa', async ({
  page,
  baseURL,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'movil', 'El pellizco es táctil: solo en el proyecto móvil');
  const problems = watch(page, new URL(baseURL ?? '').origin);
  await startAs(page, 'Viajero Pellizco');
  await openPlannerOfNewTrip(page, 'Pellizco de prueba');
  await openPlannerMap(page);
  await expect(worldMap(page)).toHaveAttribute('aria-busy', 'false');

  await pinch(page, true);
  await expect.poll(() => layerScale(page)).toBeGreaterThan(2);
  const zoomedIn = await layerScale(page);
  await pinch(page, false);
  await expect.poll(() => layerScale(page)).toBeLessThan(zoomedIn);

  // En el globo, el pellizco cambia la escala de la proyección: el trazado de España cambia.
  await page.getByRole('button', { name: 'Globo 3D' }).click();
  await expect(worldMap(page)).toHaveAttribute('data-projection', 'orthographic');
  const before = await country(page, '724').getAttribute('d');
  await pinch(page, true);
  await expect(country(page, '724')).not.toHaveAttribute('d', before ?? '');
  expect(problems).toEqual([]);
});

/** Memoria JS en uso tras forzar la recolección de basura (CDP). */
async function heapAfterGc(cdp: CDPSession): Promise<number> {
  for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  return usedSize;
}

/**
 * Objetos vivos (también los desconectados del DOM) de una clase del navegador, tras recolectar. El
 * array de `queryObjects` retiene lo que encuentra mientras su grupo exista: se libera al contar, o
 * la propia medición mantendría vivo el mapa montado en ese momento.
 */
async function liveObjects(cdp: CDPSession, constructorName: string): Promise<number> {
  for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage');
  const objectGroup = 'tr-heap-probe';
  try {
    const proto = await cdp.send('Runtime.evaluate', {
      expression: `${constructorName}.prototype`,
      objectGroup,
    });
    const { objects } = await cdp.send('Runtime.queryObjects', {
      prototypeObjectId: proto.result.objectId!,
      objectGroup,
    });
    const count = await cdp.send('Runtime.callFunctionOn', {
      objectId: objects.objectId!,
      functionDeclaration: 'function () { return this.length; }',
      returnByValue: true,
    });
    return count.result.value as number;
  } finally {
    await cdp.send('Runtime.releaseObjectGroup', { objectGroup });
  }
}

/** Listeners registrados en `window` y en `document` (ahí deja d3-zoom los suyos durante un gesto). */
async function globalListeners(cdp: CDPSession): Promise<number> {
  let total = 0;
  const objectGroup = 'tr-listener-probe';
  for (const expression of ['window', 'document']) {
    const { result } = await cdp.send('Runtime.evaluate', { expression, objectGroup });
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', {
      objectId: result.objectId!,
    });
    total += listeners.length;
  }
  await cdp.send('Runtime.releaseObjectGroup', { objectGroup });
  return total;
}

test('S10 (ADR-004): 20 ciclos de montar y desmontar sin crecer la memoria ni dejar listeners', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio', 'La medición de memoria basta en un proyecto');
  test.setTimeout(120_000);
  await startAs(page, 'Viajero Memoria');
  await openPlannerOfNewTrip(page, 'Memoria de prueba');
  await openPlannerMap(page);
  const cycle = async () => {
    await phase(page, 'Reservas').click();
    await expect(worldMap(page)).toHaveCount(0);
    await phase(page, 'Planificador').click();
    await openPlannerMap(page);
    await expect(worldMap(page).locator('[data-country]')).toHaveCount(177);
    // Un gesto en cada ciclo, para que también se monten y desmonten los listeners del zoom.
    await page.getByRole('button', { name: 'Acercar mapa' }).click();
    await expect(countriesLayer(page)).toHaveAttribute('transform', /scale\(1\.5\)/);
  };

  // Calentamiento: chunk diferido, atlas en caché y compilaciones del motor JS. Medido en S04: la
  // memoria sube ~4,4 % en los primeros ciclos y después se queda plana (sin fuga); con solo 3 ciclos
  // de calentamiento la referencia quedaba baja y el test rozaba el 5 %.
  for (let i = 0; i < 10; i++) await cycle();
  const cdp = await page.context().newCDPSession(page);
  const heapBefore = await heapAfterGc(cdp);
  const svgsBefore = await liveObjects(cdp, 'SVGSVGElement');
  const pathsBefore = await liveObjects(cdp, 'SVGPathElement');
  const listenersBefore = await globalListeners(cdp);

  for (let i = 0; i < 20; i++) await cycle();

  const heapAfter = await heapAfterGc(cdp);
  const growth = (heapAfter - heapBefore) / heapBefore;
  testInfo.annotations.push({
    type: 'heap',
    description: `${heapBefore} → ${heapAfter} bytes (${(growth * 100).toFixed(2)} %)`,
  });
  expect(growth).toBeLessThanOrEqual(0.05);
  // Ningún mapa desmontado sigue vivo: mismos SVG y trazados que con un solo mapa montado.
  expect(await liveObjects(cdp, 'SVGSVGElement')).toBe(svgsBefore);
  expect(await liveObjects(cdp, 'SVGPathElement')).toBe(pathsBefore);
  expect(await globalListeners(cdp)).toBe(listenersBefore);
  await cdp.detach();
});

test('cierre de S04: icono del medio en la insignia, centrar al tocar un pin (P14) y «Limpiar todo el mapa» (M01)', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(60_000);
  const problems = watch(page, new URL(baseURL ?? '').origin);
  await startAs(page, 'Viajera Cierre S04');
  await openPlannerOfNewTrip(page, 'Cierre de S04');
  const status = page.getByTestId('planner-status');
  for (const [query, name] of [
    ['madr', 'Madrid'],
    ['valen', 'Valencia'],
  ]) {
    await page.getByLabel('Buscar ciudad').fill(query);
    await page
      .getByTestId('city-results')
      .getByRole('button', { name: new RegExp(name) })
      .first()
      .click();
    await expect(status).toContainText(`${name} añadida`);
  }
  await openPlannerMap(page);

  // P14: la insignia del tramo lleva el icono del medio (auto, por estar a menos de 450 km).
  const badge = worldMap(page).locator('[data-leg-badge]');
  await expect(badge).toHaveCount(1);
  await expect(badge).toHaveAttribute('data-transport', 'train');
  expect(await badge.locator('.tr-map-route-badge-icon > *').count()).toBeGreaterThan(0);

  // P14: tocar un pin centra el mapa y acerca (el zoom pasa de 1); el cursor lo indica.
  await expect(worldMap(page).locator('[data-stop]').first()).toHaveCSS('cursor', 'pointer');
  const layer = countriesLayer(page);
  const before = await layer.getAttribute('transform');
  await worldMap(page).locator('[data-stop]').first().dispatchEvent('click');
  await expect
    .poll(async () => {
      const transform = (await layer.getAttribute('transform')) ?? '';
      return Number(/scale\(([\d.]+)/.exec(transform)?.[1] ?? 1);
    })
    .toBeGreaterThan(5);
  expect(await layer.getAttribute('transform')).not.toBe(before);

  // M01: confirma y vacía la ruta en edición.
  await openPlannerStops(page);
  await page.getByTestId('clear-map').click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('¿Limpiar paradas de la ruta?');
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await openPlannerMap(page);
  await expect(worldMap(page).locator('[data-stop]')).toHaveCount(2);
  await openPlannerStops(page);
  await page.getByTestId('clear-map').click();
  await page.getByTestId('confirm-dialog-ok').click();
  await expect(status).toHaveText('Mapa y paradas de la ruta en edición restablecidos');
  await openPlannerMap(page);
  await expect(worldMap(page).locator('[data-stop]')).toHaveCount(0);
  await page.reload();
  await expect(worldMap(page).locator('[data-stop]')).toHaveCount(0);

  // M01: con la ruta ya vacía el botón «Limpiar paradas» se oculta.
  await openPlannerStops(page);
  await expect(page.getByTestId('clear-map')).toHaveCount(0);
  expect(problems).toEqual([]);
});

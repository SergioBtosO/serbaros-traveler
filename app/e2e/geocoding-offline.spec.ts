import { expect, test, type Page } from '@playwright/test';
import { submitTripModal } from './trip-modal';

const NOMINATIM = 'https://nominatim.openstreetmap.org';

async function startInPlanner(page: Page) {
  await page.goto('/');
  await expect(page).toHaveURL(/\/bienvenida$/);
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill('Viajera Geo');
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();

  await page.goto('/viajes/nuevo');
  const modal = page.getByRole('dialog');
  await modal.getByLabel('Título del viaje').fill('Ruta Geocoding');
  await modal.getByLabel('Fecha de inicio').fill('2027-06-01');
  await modal.getByLabel('Fecha de regreso').fill('2027-06-05');
  await submitTripModal(modal, 'Iniciar viaje');
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
  await page
    .getByRole('navigation', { name: 'Secciones del Planificador' })
    .getByRole('link', { name: 'Mapa' })
    .click();
  await expect(page.getByTestId('world-map').locator('[data-country]')).toHaveCount(177, {
    timeout: 15000,
  });
  await page
    .getByRole('navigation', { name: 'Secciones del Planificador' })
    .getByRole('link', { name: 'Rutas' })
    .click();
}

test('TV1-038b: caché IndexedDB de 30 días responde offline sin repetir petición a Nominatim', async ({
  page,
  context,
}) => {
  const nominatimCalls: string[] = [];
  await page.route(`${NOMINATIM}/search**`, (route) => {
    nominatimCalls.push(route.request().url());
    return route.fulfill({
      json: [
        {
          lat: '-13.5319',
          lon: '-71.9675',
          name: 'Cusco',
          address: { city: 'Cusco', country: 'Perú' },
        },
      ],
    });
  });

  await startInPlanner(page);

  const search = page.getByLabel('Buscar ciudad');
  await search.fill('Cusco');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  const results = page.getByTestId('city-results');
  await expect(results).toContainText('Cusco');
  await expect(results).toContainText('colaboradores de OpenStreetMap');
  // La lista local puede mostrar «Cusco» antes de que llegue la respuesta: esperar a la petición.
  await expect.poll(() => nominatimCalls.length).toBe(1);

  // Recargar y cortar la red: la consulta normalizada «cusco» debe salir desde IndexedDB.
  await page.reload();
  await expect(page.getByLabel('Buscar ciudad')).toBeVisible({ timeout: 15000 });
  await context.setOffline(true);

  await page.getByLabel('Buscar ciudad').fill('  CUSCO ');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(results).toContainText('Cusco');
  await expect(results).toContainText('colaboradores de OpenStreetMap');
  expect(nominatimCalls).toHaveLength(1);

  await context.setOffline(false);
});

test('TV1-038b: /config/features.json con nominatimEnabled=false degrada a lista local con atribución OSM', async ({
  page,
}) => {
  const nominatimCalls: string[] = [];
  await page.route(`${NOMINATIM}/search**`, (route) => {
    nominatimCalls.push(route.request().url());
    return route.abort();
  });
  await page.route('**/config/features.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ nominatimEnabled: false }),
    }),
  );

  await startInPlanner(page);

  await page.getByLabel('Buscar ciudad').fill('Madrid');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();

  const results = page.getByTestId('city-results');
  await expect(page.getByTestId('geocoder-degraded-notice')).toContainText(
    'Búsqueda mundial no disponible',
  );
  await expect(results).toContainText('colaboradores de OpenStreetMap');
  await results.getByRole('button', { name: /Madrid/ }).click();
  await expect(page.getByTestId('planner-status')).toHaveText('Madrid añadida (Parada #1)');
  expect(nominatimCalls).toEqual([]);
});

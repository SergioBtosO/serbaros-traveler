import { expect, test, type Page } from '@playwright/test';

/**
 * E2E de orígenes y recorrido (TV1-029, PR 2): añadir una ciudad como origen, la ventana M08 con quién
 * vive allí y dónde se une, la casa en el mapa, convertir una parada en origen y el recorrido de cada
 * persona en Integrantes. Cruza trips y planning por sus ACL. Datos sintéticos, sin PII real.
 */

async function startAs(page: Page, name: string) {
  await page.goto('/');
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill(name);
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
}

async function newTrip(page: Page, title: string) {
  await page.goto('/viajes');
  await page
    .getByRole('button', { name: 'Nuevo viaje', exact: true })
    .filter({ visible: true })
    .first()
    .click();
  const modal = page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });
  await modal.getByLabel('Título del viaje').fill(title);
  await modal.getByRole('button', { name: 'Iniciar viaje' }).click();
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
}

const worldMap = (page: Page) => page.getByTestId('world-map');

test('TV1-029: orígenes, quién vive allí, convertir una parada y el recorrido de cada persona', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startAs(page, 'Viajera Origen');
  await newTrip(page, 'Orígenes de prueba');
  await expect(worldMap(page).locator('[data-country]')).toHaveCount(177);
  const status = page.getByTestId('planner-status');
  const sections = page.getByRole('navigation', { name: 'Secciones del Planificador' });

  // Ruta: Madrid → Valencia.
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

  // Con paradas, la página sigue cabiendo en el ancho del móvil (sin scroll horizontal).
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()?.width ?? 0,
  );

  // «Añadir ciudad como: Origen» → Bogotá no entra en la ruta, aparece en la tarjeta y en el mapa.
  await page.getByRole('radio', { name: 'Origen' }).click();
  await page.getByLabel('Buscar ciudad').fill('bogot');
  await page
    .getByTestId('city-results')
    .getByRole('button', { name: /Bogotá/ })
    .click();
  await expect(status).toHaveText('Bogotá añadido como origen. Asigna quién vive allí.');
  await expect(page.getByTestId('stop-list').locator('li')).toHaveCount(2);
  await expect(page.getByTestId('origins-list')).toContainText('Bogotá');
  await expect(worldMap(page).locator('[data-origin]')).toHaveCount(1);
  await expect(worldMap(page).locator('[data-origin-line]')).toHaveCount(1);

  // M08: la Viajera vive en Bogotá, se une en Valencia y llega en bus.
  await page.getByRole('button', { name: 'Editar origen Bogotá' }).click();
  const m08 = page.getByRole('dialog').filter({ hasText: 'Origen: Bogotá' });
  await m08.getByLabel('Se unen en').selectOption({ label: 'Valencia' });
  await m08.getByLabel('Llegan en').selectOption({ label: 'Bus' });
  await m08.getByLabel('Viajera Origen').check();
  await m08.getByRole('button', { name: 'Guardar origen' }).click();
  await expect(status).toHaveText('Origen Bogotá guardado');
  await expect(page.getByTestId('origins-list')).toContainText('1 persona · llegan en Bus');

  // Convertir Madrid (el destino) en origen: Valencia pasa a ser el destino.
  await page.getByRole('radio', { name: 'Parada' }).click();
  await page.getByRole('button', { name: 'Convertir Madrid en origen' }).click();
  const confirm = page.getByRole('alertdialog').filter({ hasText: '¿Convertir Madrid en origen?' });
  await expect(confirm).toContainText('Valencia será el nuevo destino');
  await confirm.getByRole('button', { name: 'Convertir en origen' }).click();
  await expect(status).toHaveText('Madrid ahora es un origen');
  await expect(page.getByTestId('stop-list').locator('li')).toHaveCount(1);
  await expect(page.getByTestId('origins-list').getByRole('listitem')).toHaveCount(2);

  // Integrantes: dónde vive y su recorrido; se guarda y sigue al recargar.
  await sections.getByRole('link', { name: 'Integrantes' }).click();
  const card = page.getByTestId('members-list').getByRole('listitem').first();
  await expect(card.getByTestId('member-home')).toContainText('Vive en Bogotá');
  await page.getByRole('button', { name: 'Editar a Viajera Origen' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Editar a Viajera Origen' });
  await expect(form.getByLabel('Se une en')).toContainText('Valencia');
  await form.getByLabel('Vive en').selectOption({ label: 'Madrid' });
  await form.getByLabel('Llega en').selectOption({ label: 'Tren' });
  await form.getByRole('button', { name: 'Guardar integrante' }).click();
  await expect(card.getByTestId('member-home')).toContainText('Vive en Madrid');
  await page.reload();
  await expect(page.getByTestId('members-list').getByRole('listitem').first()).toContainText(
    'Vive en Madrid',
  );
  expect(errors).toEqual([]);
});

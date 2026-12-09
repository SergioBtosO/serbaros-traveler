import { expect, test, type Page } from '@playwright/test';
import { submitMemberModal, submitTripModal } from './trip-modal';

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
  await submitTripModal(modal, 'Iniciar viaje');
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
  const status = page.getByTestId('planner-status');
  const sections = page.getByRole('navigation', { name: 'Secciones del Planificador' });
  await sections.getByRole('link', { name: 'Mapa' }).click();
  await expect(worldMap(page).locator('[data-country]')).toHaveCount(177);
  await sections.getByRole('link', { name: 'Rutas' }).click();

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

  // Añadir Bogotá y convertirla en origen → no entra en la ruta, aparece en la tarjeta y en el mapa.
  await page.getByLabel('Buscar ciudad').fill('bogot');
  await page
    .getByTestId('city-results')
    .getByRole('button', { name: /Bogotá/ })
    .click();
  await expect(status).toContainText('Bogotá añadida');
  await page.getByRole('button', { name: 'Convertir Bogotá en origen' }).click();
  const convertBogota = page
    .getByRole('alertdialog')
    .filter({ hasText: '¿Convertir Bogotá en origen?' });
  await convertBogota.getByRole('button', { name: 'Convertir en origen' }).click();
  await expect(status).toHaveText('Bogotá ahora es un origen');
  await expect(page.getByTestId('stop-list').locator('li')).toHaveCount(3);

  // Integrantes: la Viajera vive en Bogotá, se une en Valencia y llega en bus.
  await sections.getByRole('link', { name: 'Integrantes' }).click();
  await page.getByRole('button', { name: 'Editar a Viajera Origen' }).click();
  const m08 = page.getByRole('dialog').filter({ hasText: 'Editar a Viajera Origen' });
  const nextM08 = m08.getByRole('button', { name: 'Siguiente' });
  // isVisible() no espera: primero el diálogo abierto; en móvil el formulario va en dos pasos.
  await expect(m08.locator('#member-name')).toBeVisible();
  if (await nextM08.isVisible()) {
    await nextM08.click();
  }
  await m08.locator('#member-lives-in-city').fill('bogot');
  await m08
    .getByTestId('member-lives-in-results')
    .getByRole('button', { name: /Bogotá/ })
    .first()
    .click();
  await m08.getByText('Personalizar ida, vuelta o ruta parcial').click();
  await m08.getByLabel('Se une en').selectOption({ label: 'Valencia' });
  await m08.getByLabel('Llega en').selectOption({ label: 'Bus' });
  await submitMemberModal(m08);

  // En el mapa aparecen el origen y la línea de conexión.
  await sections.getByRole('link', { name: 'Mapa' }).click();
  await expect(worldMap(page).locator('[data-origin]')).toHaveCount(1);
  await expect(worldMap(page).locator('[data-origin-line]')).toHaveCount(2);
  await sections.getByRole('link', { name: 'Rutas' }).click();

  // Convertir Madrid (el destino) en origen: Valencia pasa a ser el destino.
  await page.getByRole('button', { name: 'Convertir Madrid en origen' }).click();
  const confirm = page.getByRole('alertdialog').filter({ hasText: '¿Convertir Madrid en origen?' });
  await expect(confirm).toContainText('Valencia será el nuevo destino');
  await confirm.getByRole('button', { name: 'Convertir en origen' }).click();
  await expect(status).toHaveText('Madrid ahora es un origen');
  await expect(page.getByTestId('stop-list').locator('li')).toHaveCount(1);

  // Integrantes: dónde vive y su recorrido; se guarda y sigue al recargar.
  await sections.getByRole('link', { name: 'Integrantes' }).click();
  const card = page.getByTestId('members-list').getByRole('listitem').first();
  await expect(card.getByTestId('member-home')).toContainText('Bogotá · 🚌 Bus');
  await page.getByRole('button', { name: 'Editar a Viajera Origen' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Editar a Viajera Origen' });
  const nextForm = form.getByRole('button', { name: 'Siguiente' });
  await expect(form.locator('#member-name')).toBeVisible();
  if (await nextForm.isVisible()) {
    await nextForm.click();
  }
  await expect(form.getByLabel('Se une en')).toContainText('Valencia');
  await form.getByText('Personalizar ida, vuelta o ruta parcial').click();
  await form.locator('#member-lives-in-city').fill('madr');
  await form
    .getByTestId('member-lives-in-results')
    .getByRole('button', { name: /Madrid/ })
    .first()
    .click();
  await form.getByLabel('Transporte (ida y vuelta)').selectOption({ label: 'Tren' });
  await submitMemberModal(form);
  await expect(card.getByTestId('member-home')).toContainText('Madrid');
  await page.reload();
  await expect(page.getByTestId('members-list').getByRole('listitem').first()).toContainText(
    'Madrid',
  );
  expect(errors).toEqual([]);
});

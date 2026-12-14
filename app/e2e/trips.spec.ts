import { expect, test, type Page } from '@playwright/test';
import { advanceTripModalOnMobile, fillTripDates, submitTripModal } from './trip-modal';

/**
 * E2E de viajes (TV1-021, TV1-017 y TV1-019): crear, editar, duplicar y eliminar con el modal M02 y
 * la tarjeta, persistencia en IndexedDB y destino correcto de las notificaciones. Sin PII real.
 */

async function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  return problems;
}

async function startAs(page: Page, name: string) {
  await page.goto('/');
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill(name);
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
}

/** Fecha local `YYYY-MM-DD` a `days` días de hoy. */
function inDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** El modal M02 (en móvil también hay un `dialog` «Sidebar», el cajón del menú). */
const modal = (page: Page) =>
  page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });

/** Crea un viaje desde Mis viajes con el modal «Define tu viaje» y vuelve a Mis viajes. */
async function createTrip(page: Page, title: string, start = inDays(14), end = inDays(21)) {
  await page.goto('/viajes');
  await page
    .getByRole('button', { name: 'Nuevo viaje', exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await expect(modal(page).getByRole('heading', { name: 'Define tu viaje' })).toBeVisible();
  await modal(page).getByLabel('Título del viaje').fill(title);
  await fillTripDates(modal(page), start, end);
  await submitTripModal(modal(page), 'Iniciar viaje');
  // Como el legacy, el viaje nuevo se abre en su espacio.
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
  await expect(page.getByTestId('workspace-trip-title')).toHaveText(title);
}

const card = (page: Page, title: string) =>
  page
    .locator('[data-trip-id]')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) });

test('crear un viaje: valida en el dominio, lo guarda y lo conserva al recargar', async ({
  page,
}) => {
  const problems = await watch(page);
  await startAs(page, 'Viajera E2E');

  // Validación del dominio: regreso anterior al inicio (texto del legacy).
  await page.goto('/viajes/nuevo');
  await expect(page).toHaveURL(/\/\(modal:nuevo-viaje\)$/);
  await modal(page).getByLabel('Título del viaje').fill('Japón');
  await fillTripDates(modal(page), inDays(20), inDays(10));
  const nextBtn = modal(page).getByRole('button', { name: 'Siguiente', exact: true });
  if (await nextBtn.isVisible()) {
    await nextBtn.click();
  } else {
    await modal(page).getByRole('button', { name: 'Iniciar viaje' }).click();
  }
  await expect(modal(page).locator('#trip-end-error')).toHaveText(
    'La fecha de regreso no puede ser anterior al inicio',
  );
  await page.keyboard.press('Escape');
  await expect(modal(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);

  await createTrip(page, 'Japón');
  await page.goto('/viajes');
  const japan = card(page, 'Japón');
  await expect(japan).toContainText('0 países · 0 paradas');
  // El Viajero entra como primer integrante (getViajeroAsTraveler).
  await expect(japan.getByRole('link', { name: /integrantes$/i })).toContainText('1/8');
  await expect(japan).toContainText('0\u00a0€');
  // M1 (second review de S04): «Integrantes» abre su subpestaña, no «Mapa y rutas».
  await japan.getByRole('link', { name: /integrantes$/i }).click();
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador\/integrantes$/);
  await page.goto('/viajes');

  await page.reload();
  await expect(card(page, 'Japón')).toBeVisible();
  await page.goto('/');
  await expect(page.locator('[data-trip-id]').first()).toContainText('Japón');
  expect(problems).toEqual([]);
});

test('editar, duplicar y eliminar desde la tarjeta (D-21: confirmar al borrar)', async ({
  page,
}) => {
  const problems = await watch(page);
  await startAs(page, 'Viajera E2E');
  await createTrip(page, 'Japón');
  await page.goto('/viajes');

  // Abrir Editar viaje desde el menú contextual ⋮ de la tarjeta y cerrar con Escape/Cancelar.
  await card(page, 'Japón')
    .getByRole('button', { name: 'Acciones del viaje Japón', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'Editar viaje Japón' }).click();
  await expect(modal(page).getByRole('heading', { name: 'Editar tu viaje' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(modal(page)).toHaveCount(0);

  // Editar: el modal se abre sobre Mis viajes y la tarjeta se actualiza al guardar.
  await card(page, 'Japón')
    .getByRole('button', { name: 'Acciones del viaje Japón', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'Editar viaje Japón' }).click();
  await expect(modal(page).getByRole('heading', { name: 'Editar tu viaje' })).toBeVisible();
  await expect(modal(page).getByLabel('Título del viaje')).toHaveValue('Japón');
  await modal(page).getByLabel('Título del viaje').fill('Japón y Corea');
  await advanceTripModalOnMobile(modal(page));
  await modal(page).getByRole('combobox', { name: 'Moneda base' }).click();
  await page.getByRole('option', { name: 'USD', exact: true }).click();
  await submitTripModal(modal(page), 'Guardar cambios');
  // D-25: cambiar la moneda base se permite y se avisa.
  await expect(modal(page).getByTestId('trip-currency-notice')).toContainText('USD');
  await modal(page).getByRole('button', { name: 'Entendido' }).click();
  await expect(modal(page)).toHaveCount(0);
  const edited = card(page, 'Japón y Corea');
  await expect(edited).toBeVisible();
  await expect(edited).toContainText('0\u00a0US$');

  // Duplicar: copia completa con «(Copia)».
  await edited
    .getByRole('button', { name: 'Acciones del viaje Japón y Corea', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'Duplicar viaje Japón y Corea' }).click();
  await expect(page.getByTestId('trips-notice')).toHaveText('Viaje duplicado');
  await expect(card(page, 'Japón y Corea (Copia)')).toBeVisible();
  await expect(page.getByText('3 viajes')).toHaveCount(0);
  await expect(page.getByText('2 viajes')).toBeVisible();

  // Eliminar: cancelar no borra; confirmar borra y avisa.
  const copy = card(page, 'Japón y Corea (Copia)');
  await copy
    .getByRole('button', { name: 'Acciones del viaje Japón y Corea (Copia)', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'Eliminar viaje Japón y Corea (Copia)' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('No se puede deshacer');
  await confirm.getByRole('button', { name: 'Cancelar' }).click();
  await expect(card(page, 'Japón y Corea (Copia)')).toBeVisible();

  await copy
    .getByRole('button', { name: 'Acciones del viaje Japón y Corea (Copia)', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'Eliminar viaje Japón y Corea (Copia)' }).click();
  await page.getByTestId('confirm-dialog-ok').click();
  await expect(page.getByTestId('trips-notice')).toHaveText('"Japón y Corea (Copia)" eliminado');
  await expect(card(page, 'Japón y Corea (Copia)')).toHaveCount(0);
  await page.reload();
  await expect(card(page, 'Japón y Corea')).toBeVisible();
  await expect(page.getByText('1 viaje', { exact: true })).toBeVisible();
  expect(problems).toEqual([]);
});

test('las notificaciones de un viaje real llevan a su destino (TV1-019)', async ({ page }) => {
  const problems = await watch(page);
  await startAs(page, 'Viajera E2E');
  await createTrip(page, 'Lisboa', inDays(5), inDays(9));

  await page.goto('/notificaciones');
  const link = page.getByRole('link', { name: /Lisboa empieza en 5 días/ });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/agenda$/);
  await expect(page.getByTestId('workspace-trip-title')).toHaveText('Lisboa');

  // Un viaje que no existe no abre su fase.
  await page.goto('/viajes/00000000-0000-4000-8000-000000000000/agenda');
  await expect(page.getByRole('heading', { name: 'Este viaje no existe' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('el selector unificado de fechas no se solapa en tablet (768px) y permite elegir rango', async ({
  page,
}) => {
  test.skip(test.info().project.name !== 'escritorio', 'Prueba ancho tablet explícitamente');
  const problems = await watch(page);
  await page.setViewportSize({ width: 768, height: 1024 });
  await startAs(page, 'Viajera iPad');

  await page.goto('/viajes/nuevo');
  const dlg = modal(page);
  await expect(dlg).toBeVisible();

  const trigger = dlg.getByTestId('trip-date-range-trigger');
  await expect(trigger).toBeVisible();
  await trigger.click();

  const panel = dlg.getByTestId('date-range-panel');
  await expect(panel).toBeVisible();

  // Verifica que ambos inputs nativos están apilados verticalmente sin solaparse ni desbordar el panel.
  const layout = await page.evaluate(() => {
    const start = document.querySelector('#trip-start-date')?.getBoundingClientRect();
    const end = document.querySelector('#trip-end-date')?.getBoundingClientRect();
    const panelRect = document
      .querySelector('[data-testid="date-range-panel"]')
      ?.getBoundingClientRect();
    return { start, end, panelRect };
  });
  expect(layout.start).toBeTruthy();
  expect(layout.end).toBeTruthy();
  expect(layout.panelRect).toBeTruthy();
  expect(layout.end!.top).toBeGreaterThanOrEqual(layout.start!.bottom);
  expect(layout.start!.right).toBeLessThanOrEqual(layout.panelRect!.right + 1);
  expect(layout.end!.right).toBeLessThanOrEqual(layout.panelRect!.right + 1);

  // Elegir dos días en el calendario cierra el panel y actualiza el resumen unificado.
  const cells = panel.locator('button[data-iso]');
  const firstIso = await cells.nth(10).getAttribute('data-iso');
  const secondIso = await cells.nth(14).getAttribute('data-iso');
  await cells.nth(10).click();
  await cells.nth(14).click();
  await expect(panel).toHaveCount(0);
  await expect(trigger).toContainText('4 noches');
  expect(firstIso).toBeTruthy();
  expect(secondIso).toBeTruthy();
  expect(problems).toEqual([]);
});

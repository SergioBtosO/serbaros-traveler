import { expect, test, type Page } from '@playwright/test';
import { advanceTripModalOnMobile, submitTripModal } from './trip-modal';

/**
 * E2E del Resumen del Planificador (P08, cierre de S04, D-38): estado temporal (RN-08), preparación
 * 0/3 con enlaces (RN-09) y definición del viaje. Datos sintéticos; la búsqueda usa la lista local.
 */

async function startAs(page: Page, name: string) {
  await page.goto('/');
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill(name);
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
}

test('P08: Resumen con cuenta regresiva, preparación 0/3 y definición', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startAs(page, 'Viajera Resumen');
  await page.goto('/viajes');
  await page
    .getByRole('button', { name: 'Nuevo viaje', exact: true })
    .filter({ visible: true })
    .first()
    .click();
  const modal = page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });
  await modal.getByLabel('Título del viaje').fill('Resumen de prueba');
  await submitTripModal(modal, 'Iniciar viaje');
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);

  const sections = page.getByRole('navigation', { name: 'Secciones del Planificador' });
  await sections.getByRole('link', { name: 'Resumen' }).click();
  await expect(page).toHaveURL(/\/planificador\/resumen$/);
  // M02 propone fechas; aún sin paradas, y quien crea el viaje entra confirmado.
  await expect(page.getByTestId('summary-countdown')).toHaveText(/^\s*Faltan \d+ días\s*$/);
  await expect(page.getByTestId('summary-readiness')).toHaveText('1 / 3 listos');
  await expect(page.getByTestId('summary-definition')).toContainText(/\d{2}\/\d{2}\/\d{4} –/);
  await expect(page.getByTestId('summary-definition')).toContainText('Sin meta');

  // «Configurar» abre «Editar viaje» (outlet `modal`); al cerrarlo, el Resumen se recarga.
  const editModal = page.getByRole('dialog').filter({ hasText: 'Editar tu viaje' });
  await page.getByRole('button', { name: 'Configurar' }).click();
  await expect(editModal).toBeVisible();
  await advanceTripModalOnMobile(editModal);
  await editModal.getByRole('radio', { name: 'Por grupo' }).click();
  await editModal.getByLabel('Importe').fill('3000');
  await editModal.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(editModal).toHaveCount(0);
  await expect(page).toHaveURL(/\/planificador\/resumen$/);
  await expect(page.getByTestId('summary-definition')).toContainText('3.000,00\u00a0€ / grupo');

  await page.getByRole('button', { name: 'Editar ruta' }).click();
  await expect(page).toHaveURL(/\/planificador$/);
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

  await sections.getByRole('link', { name: 'Resumen' }).click();
  await expect(page.getByTestId('summary-readiness')).toHaveText('3 / 3 listos');
  await expect(page.locator('li[data-ready="true"]')).toHaveCount(3);
  await expect(page.getByText(/Ruta 1: 2 paradas · 4 noches/)).toBeVisible();
  // Bitácora (RN-10): cada cambio guardado, de lo más reciente a lo más antiguo.
  const history = page.getByTestId('summary-history');
  await expect(history.locator('li').first()).toContainText('Se añadió parada #2: Valencia');
  await expect(history).toContainText('Se añadió parada #1: Madrid');
  await expect(history).toContainText('Rutas');

  await page.getByRole('button', { name: 'Ver presupuesto' }).click();
  await expect(page).toHaveURL(/\/planificador\/presupuesto$/);

  // En el móvil, el Resumen cabe en el ancho.
  await sections.getByRole('link', { name: 'Resumen' }).click();
  await expect(page.getByTestId('summary-readiness')).toBeVisible();

  // «Borrar historial» pide confirmación (D-21) y deja la lista vacía, también al recargar.
  await page.getByRole('button', { name: 'Borrar historial' }).click();
  await page.getByTestId('confirm-dialog-ok').click();
  await expect(page.getByTestId('summary-history-empty')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('summary-history-empty')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()?.width ?? 0,
  );
  expect(errors).toEqual([]);
});

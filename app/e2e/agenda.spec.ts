import { expect, test, type Page } from '@playwright/test';
import { submitTripModal } from './trip-modal';

/**
 * E2E de la Agenda (TV1-033, P21–P24, M09, M10): el calendario sale de la ruta de agenda y empieza en la
 * fecha de inicio del viaje, las entradas propias se crean a las 10:00, se
 * califican, sobreviven a la recarga y se borran con confirmación (D-21). Datos sintéticos, sin PII;
 * la búsqueda usa la lista local de ciudades populares (sin tráfico a Nominatim).
 * Mientras bookings (TV1-031/032) no esté fusionado, Reservas responde «sin partidas».
 */

async function startAs(page: Page, name: string) {
  await page.goto('/');
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill(name);
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
}

async function tripWithRoute(page: Page): Promise<string> {
  await page.goto('/viajes');
  await page
    .getByRole('button', { name: 'Nuevo viaje', exact: true })
    .filter({ visible: true })
    .first()
    .click();
  const modal = page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });
  await modal.getByLabel('Título del viaje').fill('Agenda de prueba');
  await submitTripModal(modal, 'Iniciar viaje');
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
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
  return page.url().replace(/\/planificador$/, '/agenda');
}

test('TV1-033: calendario de la ruta de agenda, entradas, calificación y borrado confirmado', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startAs(page, 'Viajera Agenda');
  const agendaUrl = await tripWithRoute(page);
  await page.goto(agendaUrl);

  await expect(page.getByTestId('agenda-title')).toHaveText('Agenda');
  // El viaje nuevo trae fechas por defecto: el calendario empieza en su startDate y suma 2 + 2 noches.
  await expect(page.getByTestId('agenda-subtitle')).toContainText('2 paradas · 4 días programados');

  // Hoy/Día: el día 1 es el de inicio, con la noche en Madrid.
  await expect(page.getByTestId('agenda-day-title')).toContainText('Día 1');
  const items = page.getByTestId('agenda-day-items');
  await expect(items).toContainText('Alojamiento en Madrid');
  await expect(items).toContainText('Check-in');

  // M09: nueva actividad a las 10:00 por defecto.
  await page
    .getByTestId('agenda-add-entry')
    .or(page.getByRole('button', { name: 'Actividad', exact: true }))
    .filter({ visible: true })
    .first()
    .click();
  const entryDialog = page.getByRole('dialog', { name: 'Nueva actividad del día' });
  await expect(entryDialog.getByLabel('Hora')).toHaveValue('10:00');
  await entryDialog.getByLabel('Título').fill('Museo del Prado');
  await entryDialog.getByLabel('Lugar').fill('Madrid');
  await entryDialog.getByRole('button', { name: 'Guardar actividad' }).click();
  await expect(entryDialog).toBeHidden();
  await expect(page.getByTestId('agenda-status')).toContainText('Museo del Prado');
  await expect(items).toContainText('10:00');

  // M10: hecho y 4 estrellas → avance y nota media.
  await page.getByRole('button', { name: 'Calificar Museo del Prado' }).click();
  const rateDialog = page.getByRole('dialog', { name: /Calificar: Museo del Prado/ });
  await rateDialog.getByTestId('experience-done').check();
  await rateDialog.getByTestId('experience-rating-4').check();
  await rateDialog.getByLabel('Reseña').fill('Imprescindible');
  await rateDialog.getByRole('button', { name: 'Guardar calificación' }).click();
  await expect(rateDialog).toBeHidden();
  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('agenda-rating')).toContainText('4 ★');
  await expect(page.getByTestId('agenda-progress')).not.toHaveText('0 %');

  // Persiste tras recargar (IndexedDB).
  await page.reload();
  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('agenda-rating')).toContainText('4 ★');
  await page.getByRole('tab', { name: 'Hoy / Día' }).click();
  await expect(page.getByTestId('agenda-day-items')).toContainText('Museo del Prado');

  // Calificaciones (P24).
  await page.getByRole('tab', { name: /Calificaciones/ }).click();
  await expect(page.getByTestId('agenda-reviews-list')).toContainText('Imprescindible');

  // Semana (P22) y Mes (P23) con franjas por destino; el teclado mueve el día enfocado.
  await page.getByRole('tab', { name: 'Semana' }).click();
  await expect(page.getByTestId('agenda-week-day')).toHaveCount(7);
  await page.getByRole('tab', { name: 'Mes' }).click();
  const grid = page.getByRole('grid');
  await expect(grid).toBeVisible();
  await expect(
    page.getByTestId('agenda-month-stripe').filter({ hasText: 'Madrid' }).first(),
  ).toBeVisible();
  const focusable = grid.locator('[data-testid="agenda-month-day"][tabindex="0"]');
  await expect(focusable).toHaveCount(1);
  const before = await focusable.getAttribute('data-date');
  await focusable.focus();
  await page.keyboard.press('ArrowRight');
  const roving = grid.locator('[data-testid="agenda-month-day"][tabindex="0"]');
  await expect(roving).not.toHaveAttribute('data-date', before ?? '');
  await expect(roving).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(roving).toHaveAttribute('data-date', before ?? '');
  await expect(roving).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('tab', { name: 'Hoy / Día' })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // D-21: borrar pide confirmación; cancelar no borra.
  await page.getByRole('button', { name: 'Eliminar Museo del Prado' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('¿Eliminar «Museo del Prado»?');
  await confirm.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByTestId('agenda-day-items')).toContainText('Museo del Prado');
  await page.getByRole('button', { name: 'Eliminar Museo del Prado' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar actividad' }).click();
  await expect(page.getByTestId('agenda-day-items')).not.toContainText('Museo del Prado');
  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('agenda-rating')).toHaveText('—');

  expect(errors).toEqual([]);
});

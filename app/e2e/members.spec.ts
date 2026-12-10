import { expect, test, type Page } from '@playwright/test';
import { clickAddMember, submitMemberModal, submitTripModal } from './trip-modal';

/**
 * E2E de Integrantes del Planificador (TV1-029, P11): subpestaña con su URL, alta con datos
 * personales, campos obligatorios (RN-11), estados, baja y reactivación (D-16, D-32), borrado con
 * confirmación (D-21) y persistencia. Datos sintéticos, sin PII real.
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

test('TV1-029: integrantes del viaje, con campos, estados, baja, reactivación y borrado', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startAs(page, 'Viajero Grupo');
  await newTrip(page, 'Integrantes de prueba');

  const sections = page.getByRole('navigation', { name: 'Secciones del Planificador' });
  await expect(sections.getByRole('link', { name: 'Rutas' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await sections.getByRole('link', { name: 'Integrantes' }).click();
  await expect(page).toHaveURL(/\/planificador\/integrantes$/);
  // Integrantes no carga el mapa.
  await expect(page.getByTestId('world-map')).toHaveCount(0);
  await expect(
    page.getByText('Estos datos se guardan solo en este dispositivo').first(),
  ).toBeVisible();

  const list = page.getByTestId('members-list').getByRole('listitem');
  const status = page.getByTestId('members-status');
  // El Viajero ya es el organizador del viaje (TV1-020).
  await expect(list).toHaveCount(1);
  await expect(list.first()).toContainText('Viajero Grupo');

  // «Campos»: el correo pasa a ser obligatorio.
  await page.getByRole('button', { name: 'Campos' }).click();
  const fields = page
    .getByRole('dialog')
    .filter({ hasText: 'Datos solicitados a los integrantes' });
  await fields.getByLabel('Correo electrónico: se pide como').selectOption('required');
  await fields.getByRole('button', { name: 'Guardar campos' }).click();
  await expect(status).toHaveText('Datos solicitados guardados');

  // Alta: sin correo no se guarda; con correo, sí.
  await clickAddMember(page);
  const form = page.getByRole('dialog').filter({ hasText: 'Añadir integrante' });
  await form.getByLabel('Nombre (obligatorio)').fill('Ana Viajera');
  await form.getByText('Datos opcionales').click();
  await form.getByLabel('Ciudad (opcional)').fill('Bogotá');
  const nextMemberStep = form.getByRole('button', { name: 'Siguiente' });
  if (await nextMemberStep.isVisible()) {
    await nextMemberStep.click();
    await expect(form).toContainText('Correo electrónico es obligatorio.');
  } else {
    await submitMemberModal(form);
    await expect(form.getByRole('alert')).toContainText('obligatorios');
  }
  await form.getByLabel('Correo electrónico (obligatorio)').fill('ana@example.com');
  await submitMemberModal(form);
  await expect(status).toHaveText('Ana Viajera añadido al viaje');
  await expect(list).toHaveCount(2);
  await expect(list.nth(1)).toContainText('Bogotá');
  await expect(page.getByTestId('members-counter')).toContainText('2 /');

  // Pendiente, baja y reactivación.
  await page.getByRole('button', { name: 'Ana Viajera: Confirmado. Cambiar a Pendiente' }).click();
  await expect(page.getByTestId('members-summary')).toContainText('1 confirmados • 1 pendientes');
  await page.getByRole('button', { name: 'Dar de baja a Ana Viajera' }).click();
  await expect(list.nth(1)).toContainText('De baja');
  await expect(page.getByTestId('members-counter')).toContainText('1 /');
  await page.reload();
  await expect(list.nth(1)).toContainText('De baja');
  await page.getByRole('button', { name: 'Reactivar a Ana Viajera' }).click();
  await expect(status).toHaveText('Ana Viajera reactivado como Pendiente');

  // Borrado con confirmación.
  await page.getByRole('button', { name: 'Eliminar a Ana Viajera' }).click();
  const confirm = page.getByRole('alertdialog').filter({ hasText: '¿Eliminar a Ana Viajera?' });
  await confirm.getByRole('button', { name: 'Eliminar integrante' }).click();
  await expect(list).toHaveCount(1);

  // Volver a «Mapa»: el mapa carga.
  await sections.getByRole('link', { name: 'Mapa' }).click();
  await expect(page.getByTestId('world-map').locator('[data-country]')).toHaveCount(177);
  expect(errors).toEqual([]);
});

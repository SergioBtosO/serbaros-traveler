import { expect, test, type Page } from '@playwright/test';
import { clickAddMember, clickNewGroup, submitMemberModal, submitTripModal } from './trip-modal';

/**
 * E2E de Grupos y presencia (TV1-029, PR 3): grupos por origen con su tramo, grupos personalizados con
 * tipos y fusión de iguales (RN-19), eliminar con confirmación, y el recorrido en Integrantes. Datos
 * sintéticos, sin PII real.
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

test('TV1-029: grupos por origen y personalizados, y el recorrido de cada persona', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startAs(page, 'Viajero Grupos');
  await newTrip(page, 'Grupos de prueba');
  const sections = page.getByRole('navigation', { name: 'Secciones del Planificador' });
  const status = page.getByTestId('planner-status');

  // Ruta Madrid → Valencia → Barcelona y un origen, Bogotá, que se une en Valencia.
  for (const [query, name] of [
    ['madr', 'Madrid'],
    ['valen', 'Valencia'],
    ['barce', 'Barcelona'],
  ]) {
    await page.getByLabel('Buscar ciudad').fill(query);
    await page
      .getByTestId('city-results')
      .getByRole('button', { name: new RegExp(name) })
      .first()
      .click();
    await expect(status).toContainText(`${name} añadida`);
  }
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

  // Integrantes: el Viajero vive en Bogotá y se une en Valencia; Ana no tiene origen.
  await sections.getByRole('link', { name: 'Integrantes' }).click();
  await page.getByRole('button', { name: 'Editar a Viajero Grupos' }).click();
  const editForm = page.getByRole('dialog').filter({ hasText: 'Editar a Viajero Grupos' });
  const nextStep = editForm.getByRole('button', { name: 'Siguiente' });
  // isVisible() no espera: primero el diálogo abierto; en móvil el formulario va en dos pasos.
  await expect(editForm.locator('#member-name')).toBeVisible();
  if (await nextStep.isVisible()) {
    await nextStep.click();
  }
  await editForm.locator('#member-lives-in-city').fill('bogot');
  await editForm
    .getByTestId('member-lives-in-results')
    .getByRole('button', { name: /Bogotá/ })
    .first()
    .click();
  await editForm.getByText('Personalizar ida, vuelta o ruta parcial').click();
  await editForm.getByLabel('Se une en').selectOption({ label: 'Valencia' });
  await submitMemberModal(editForm);

  await clickAddMember(page);
  const form = page.getByRole('dialog').filter({ hasText: 'Añadir integrante' });
  await form.getByLabel('Nombre (obligatorio)').fill('Ana Grupo');
  await submitMemberModal(form);
  const cards = page.getByTestId('members-list').getByRole('listitem');
  await expect(cards.first().getByTestId('member-route')).toContainText(
    'Valencia → Barcelona · 2 de 3 paradas',
  );
  await expect(cards.nth(1).getByTestId('member-route')).toContainText('Ruta completa');

  // Grupos por origen.
  await sections.getByRole('link', { name: 'Grupos' }).click();
  await expect(page).toHaveURL(/\/planificador\/grupos$/);
  const auto = page.getByTestId('groups-origin-list').getByRole('listitem');
  await expect(auto.first()).toContainText('Bogotá');
  await expect(auto.first()).toContainText('Viajero Grupos');
  await expect(auto.first().getByTestId('group-route')).toContainText(
    'Madrid → 1 parada → Barcelona · Ruta completa',
  );
  await expect(page.getByTestId('groups-origin-list')).toContainText('Sin origen');

  // Personalizados: una pareja; otro grupo con las mismas personas suma su tipo (RN-19).
  const groupStatus = page.getByTestId('groups-status');
  for (const [name, type] of [
    ['Pareja', 'Pareja'],
    ['Habitación 1', 'Habitación'],
  ]) {
    await clickNewGroup(page);
    const dialog = page.getByRole('dialog').filter({ hasText: 'Nuevo grupo' });
    await dialog.getByLabel('Nombre').fill(name);
    await dialog.getByLabel(type, { exact: true }).check();
    await dialog.getByLabel('Viajero Grupos').check();
    await dialog.getByLabel('Ana Grupo').check();
    await dialog.getByRole('button', { name: 'Guardar grupo' }).click();
    // Espera a que la ventana se cierre antes de abrir la siguiente.
    await expect(dialog).toHaveCount(0);
  }
  await expect(groupStatus).toHaveText(
    'Ya había un grupo con las mismas personas: se le han sumado los tipos',
  );
  const custom = page.getByTestId('groups-custom-list').getByRole('listitem');
  await expect(custom).toHaveCount(1);
  await expect(custom.first()).toContainText('Pareja');
  await expect(custom.first()).toContainText('Habitación');

  // Se guarda y, al eliminarlo, pide confirmación.
  await page.reload();
  await expect(custom).toHaveCount(1);
  await page.getByRole('button', { name: 'Eliminar grupo Pareja' }).click();
  const confirm = page.getByRole('alertdialog').filter({ hasText: '¿Eliminar el grupo «Pareja»?' });
  await confirm.getByRole('button', { name: 'Eliminar grupo' }).click();
  await expect(page.getByTestId('groups-custom-list')).toHaveCount(0);
  expect(errors).toEqual([]);
});

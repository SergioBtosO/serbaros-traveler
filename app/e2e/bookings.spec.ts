import { expect, test, type Page } from '@playwright/test';
import { submitTripModal } from './trip-modal';

/**
 * E2E de Reservas (TV1-031/032, P15–P20): puerta con aprobación sin 3/3 tras confirmar (D-42),
 * generación desde la ruta de agenda (RN-39), pestañas, ciclo de estado, alta manual «Reservado»
 * (RN-43), borrado con confirmación (D-21), persistencia, cambio de ruta de agenda con aviso (D-43) y
 * «Ver estado de aprobación» sin borrar nada (RN-46). Datos sintéticos; la búsqueda usa la lista local.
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

test('TV1-031/032: puerta, generación, partidas y cambio de ruta de agenda', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startAs(page, 'Viajera Reservas');
  await newTrip(page, 'Reservas de prueba');
  const plannerUrl = page.url();
  const bookingsUrl = plannerUrl.replace(/\/planificador$/, '/reservas');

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
    await expect(page.getByTestId('planner-status')).toContainText(`${name} añadida`);
  }

  // P15: puerta. Marcar solo la ruta y aprobar: D-42 confirma diciendo qué falta.
  await page.goto(bookingsUrl);
  const gate = page.getByTestId('booking-gate');
  await expect(gate).toBeVisible();
  await expect(page.getByTestId('bookings-pill')).toHaveText('Pendiente de aprobación');
  await gate.getByRole('button', { name: '1. Ruta aprobada' }).click();
  await expect(gate.getByRole('button', { name: '1. Ruta aprobada' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await gate.getByRole('button', { name: 'Aprobar y empezar a reservar' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('«Presupuesto aprobado» y «Integrantes confirmados»');
  await confirm.getByRole('button', { name: 'Aprobar igualmente' }).click();

  // RN-39: genera alojamientos y el tramo; el resumen muestra lo previsto (D-14).
  await expect(page.getByTestId('bookings-pill')).toContainText('Reservas en curso · 0% reservado');
  await expect(page.getByTestId('bookings-status')).toContainText(
    'reservas generadas desde la ruta',
  );
  await expect(page.getByTestId('kpi-progress')).toHaveText('0%');
  await expect(page.getByTestId('checklist-count')).toHaveText('0 / 4');
  const tabs = page.getByRole('tablist', { name: 'Secciones de Reservas' });
  await expect(tabs.getByRole('tab', { name: /Alojamientos/ })).toContainText('(2)');
  await expect(tabs.getByRole('tab', { name: /Transportes/ })).toContainText('(1)');

  // P18: el tramo generado cicla de estado.
  await tabs.getByRole('tab', { name: /Transportes/ }).click();
  const transport = page.getByTestId('booking-item');
  await expect(transport).toHaveCount(1);
  await expect(transport).toContainText('Madrid → Valencia');
  await transport.getByTestId('booking-status').click();
  await expect(transport.getByTestId('booking-status')).toHaveText('Reservado');

  // RN-43: alta manual en Actividades, nace «Reservado».
  await tabs.getByRole('tab', { name: /Actividades/ }).click();
  await page.getByRole('button', { name: 'Añadir actividad' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'Reserva de actividad' });
  await expect(form.getByLabel('Estado de reserva')).toHaveValue('reserved');
  await form.getByLabel('Nombre / Proveedor (obligatorio)').fill('Museo de prueba');
  await form.getByLabel('Costo real total').fill('25.50');
  await form.getByLabel('Enlace de reserva (opcional, http o https)').fill('javascript:alert(1)');
  await form.getByRole('button', { name: 'Guardar reserva' }).click();
  await expect(form.getByRole('alert')).toContainText('http:// o https://');
  await form.getByLabel('Enlace de reserva (opcional, http o https)').fill('https://example.test');
  await form.getByRole('button', { name: 'Guardar reserva' }).click();
  const activity = page.getByTestId('booking-item').filter({ hasText: 'Museo de prueba' });
  await expect(activity.getByTestId('booking-status')).toHaveText('Reservado');
  await expect(activity.getByTestId('booking-cost')).toHaveText('25,50\u00a0€');

  // D-21: borrar pide confirmación; cancelar no borra.
  await activity.getByRole('button', { name: 'Eliminar Museo de prueba' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
  await expect(activity).toHaveCount(1);

  // Persistencia tras recargar.
  await page.reload();
  await expect(page.getByTestId('bookings-pill')).toContainText('Reservas en curso');
  await expect(tabs.getByRole('tab', { name: /Actividades/ })).toContainText('(1)');
  await tabs.getByRole('tab', { name: /Por destino/ }).click();
  await expect(page.getByTestId('destination-stop')).toHaveCount(2);
  await expect(page.getByTestId('destination-leg')).toHaveCount(1);

  // D-43: con trabajo, cambiar la ruta de agenda pide confirmación y solo invalida la ruta.
  await page.goto(plannerUrl);
  await page.getByRole('button', { name: 'Añadir ruta' }).click();
  await page.getByRole('menuitem', { name: 'Nueva ruta vacía' }).click();
  await page.getByTestId('route-actions-btn').click();
  await page.getByRole('menuitem', { name: 'Usar para la Agenda' }).click();
  const agenda = page.getByRole('alertdialog');
  await expect(agenda).toContainText('tendrás que volver a aprobarla en Reservas');
  await agenda.getByRole('button', { name: 'Cambiar ruta de agenda' }).click();
  await expect(page.getByTestId('planner-status')).toContainText('es ahora la ruta de Reservas');

  await page.goto(bookingsUrl);
  await expect(page.getByTestId('bookings-pill')).toContainText('Reservas en curso');
  await page
    .getByRole('tablist', { name: 'Secciones de Reservas' })
    .getByRole('tab', { name: /Actividades/ })
    .click();
  await expect(page.getByTestId('booking-item')).toHaveCount(1);

  // RN-46: «Ver estado de aprobación» vuelve a la puerta sin borrar nada; la ruta queda sin aprobar.
  await page.getByRole('button', { name: 'Ver estado de aprobación' }).click();
  await expect(gate).toBeVisible();
  await expect(gate.getByRole('button', { name: '1. Ruta aprobada' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(gate.getByRole('button', { name: '2. Presupuesto aprobado' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(errors).toEqual([]);
});

import { expect, test, type Page } from '@playwright/test';
import {
  clickAddMember,
  clickNewBooking,
  clickNewGroup,
  submitMemberModal,
  submitTripModal,
} from './trip-modal';

/**
 * E2E de Fondo común y Grupos en Balance (TV1-036, P27, P28, M06, D-04, D-15, D-21, D-51, D-53):
 * - gasto pagado por el fondo sin aportes → déficit sin asignar visible en Liquidar y Fondo común
 * - aportar al fondo (M06) actualiza el KPI de Balance en vivo, la liquidación y persiste al recargar
 * - cerrar el fondo muestra la devolución proporcional (RN-62)
 * - eliminar un aporte con confirmación (D-21, RN-63) pasa el fondo a déficit
 * - registrar reintegro del déficit «cubre déficit» (D-51, D-53) lo salda
 * - pestaña Grupos (P28) muestra grupos personalizados con su saldo consolidado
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

test('TV1-036: Fondo común P27/M06, cierre RN-62, reintegro D-51/D-53 y Grupos P28', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await startAs(page, 'Viajera Fondo');
  await newTrip(page, 'Fondo de prueba');
  const plannerUrl = page.url();
  const membersUrl = plannerUrl.replace(/\/planificador$/, '/planificador/integrantes');
  const groupsUrl = plannerUrl.replace(/\/planificador$/, '/planificador/grupos');
  const bookingsUrl = plannerUrl.replace(/\/planificador$/, '/reservas');
  const balanceUrl = plannerUrl.replace(/\/planificador$/, '/balance');

  // 1. Añadir segunda integrante y crear un grupo personalizado.
  await page.goto(membersUrl);
  await clickAddMember(page);
  const memberDialog = page.getByRole('dialog').filter({ hasText: 'Añadir integrante' });
  await memberDialog.getByLabel('Nombre (obligatorio)').fill('Luis Fondo');
  await submitMemberModal(memberDialog);
  await expect(page.getByTestId('members-status')).toContainText('Luis Fondo añadido al viaje');

  await page.goto(groupsUrl);
  await clickNewGroup(page);
  const groupDialog = page.getByRole('dialog').filter({ hasText: 'Nuevo grupo' });
  await groupDialog.getByLabel('Nombre').fill('Equipo Norte');
  await groupDialog.getByLabel('Viajera Fondo').check();
  await groupDialog.getByLabel('Luis Fondo').check();
  await groupDialog.getByRole('button', { name: 'Guardar grupo' }).click();
  await expect(groupDialog).toHaveCount(0);

  // 2. Aprobar Reservas y registrar una partida de 120 € pagada por Fondo común.
  await page.goto(bookingsUrl);
  await page
    .getByTestId('booking-gate')
    .getByRole('button', { name: 'Aprobar y empezar a reservar' })
    .click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Aprobar igualmente' }).click();
  await clickNewBooking(page);
  const bookingDialog = page.getByRole('dialog').filter({ hasText: 'Reserva de alojamiento' });
  await bookingDialog.getByLabel('Nombre / Proveedor (obligatorio)').fill('Casa Rural');
  await bookingDialog.getByLabel('Costo real total').fill('120');
  await bookingDialog.locator('#booking-payer').selectOption({ label: 'Fondo común' });
  await bookingDialog.getByRole('button', { name: 'Guardar reserva' }).click();
  await expect(page.getByTestId('bookings-status')).toContainText('Reserva añadida');

  // 3. Abrir Balance: el KPI del fondo refleja -120,00 € y aparece el aviso de déficit sin asignar.
  await page.goto(balanceUrl);
  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('bal-kpi-fund')).toContainText('-120,00');
  await page.getByRole('tab', { name: 'Liquidar' }).click();
  await expect(page.getByTestId('unallocated-deficit-warning')).toContainText('120,00');

  // 4. Pestaña Fondo común (P27): aportar 100 € + 100 € vía M06 → sobrante +80,00 €.
  await page.getByRole('tab', { name: 'Fondo común' }).click();
  await expect(page.getByTestId('fund-deficit-banner')).toBeVisible();

  for (const [member, amount] of [
    ['Viajera Fondo', '100'],
    ['Luis Fondo', '100'],
  ]) {
    await page
      .getByTestId('fund-contribute-btn')
      .or(page.getByRole('button', { name: 'Aporte', exact: true }))
      .filter({ visible: true })
      .first()
      .click();
    const contribDialog = page.getByRole('dialog').filter({ hasText: 'Aportar al fondo común' });
    await contribDialog.locator('#fund-contrib-member').selectOption({ label: member });
    await contribDialog.locator('#fund-contrib-amount').fill(amount);
    await contribDialog.getByTestId('fund-contrib-submit').click();
    await expect(contribDialog).toHaveCount(0);
  }

  await expect(page.getByTestId('fund-available')).toContainText('80,00');
  await expect(page.getByTestId('fund-contribution-row')).toHaveCount(2);
  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('bal-kpi-fund')).toContainText('80,00');
  await page.getByRole('tab', { name: 'Fondo común' }).click();

  // Cerrar el fondo muestra la caja de devolución proporcional (RN-62) y persiste tras recargar.
  await page.getByTestId('fund-toggle-close-btn').click();
  await expect(page.getByTestId('fund-status-badge')).toHaveText('Cerrado');
  await expect(page.getByTestId('fund-refund-box')).toContainText('+40,00');

  await page.reload();
  await page.getByRole('tab', { name: 'Fondo común' }).click();
  await expect(page.getByTestId('fund-status-badge')).toHaveText('Cerrado');
  await expect(page.getByTestId('fund-available')).toContainText('80,00');

  // 5. Eliminar un aporte con confirmación (D-21, RN-63) deja déficit de -20,00 €.
  await page.getByTestId('fund-delete-contrib-btn').first().click();
  await page.getByRole('alertdialog').getByTestId('confirm-dialog-ok').click();
  await expect(page.getByTestId('fund-available')).toContainText('-20,00');
  await expect(page.getByTestId('fund-deficit-banner')).toBeVisible();

  // Registrar reintegro «cubre déficit» (D-51, D-53): un integrante lo adelanta y queda saldado.
  await page.getByTestId('fund-settle-deficit-btn').click();
  const deficitDialog = page
    .getByRole('dialog')
    .filter({ hasText: 'Registrar reintegro del déficit' });
  await deficitDialog.getByRole('radio', { name: /Lo adelantó un integrante/ }).check();
  await deficitDialog.locator('#fund-deficit-advancer').selectOption({ label: 'Viajera Fondo' });
  await deficitDialog.getByTestId('fund-deficit-submit').click();
  await expect(deficitDialog).toHaveCount(0);

  await expect(page.getByTestId('fund-available')).toContainText('0,00');
  await expect(page.getByTestId('fund-contribution-origin')).toContainText('Cubre déficit');
  await expect(page.getByTestId('fund-deficit-banner')).toHaveCount(0);

  // 6. Pestaña Grupos (P28): muestra «Equipo Norte» con saldo consolidado.
  await page.getByRole('tab', { name: 'Grupos' }).click();
  const groupCard = page.getByTestId('balance-group-card').filter({ hasText: 'Equipo Norte' });
  await expect(groupCard).toHaveCount(1);
  await expect(groupCard.getByTestId('group-standing-pill')).toHaveText('Saldado');

  expect(errors).toEqual([]);
});

import { expect, test, type Page } from '@playwright/test';
import { clickAddMember, clickNewBooking, submitMemberModal, submitTripModal } from './trip-modal';

/**
 * E2E de Balance (TV1-035, P25, P26, M05, D-21, D-48, D-50):
 * - saldos con gasto real vs. previsto (D-03, D-14)
 * - Control de gastos y filtro por categoría (P26)
 * - Registrar pago desde transferencia sugerida con pre-rellenado exacto y comprobante PDF (M05, D-13 R7, ADR-017)
 * - banner «¡Cuentas saldadas!», persistencia tras recargar, vista del comprobante y borrado con confirmación (D-21, RN-63)
 * - tasas propias del viaje sin mover lo ya registrado (D-48)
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

test('TV1-035: Balance, Control de gastos, M05 con recibo, confirmación D-21 y tasas D-48', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await startAs(page, 'Viajero Balance');
  await newTrip(page, 'Balance de prueba');
  const plannerUrl = page.url();
  const membersUrl = plannerUrl.replace(/\/planificador$/, '/planificador/integrantes');
  const bookingsUrl = plannerUrl.replace(/\/planificador$/, '/reservas');
  const balanceUrl = plannerUrl.replace(/\/planificador$/, '/balance');

  // Añadir una segunda integrante.
  await page.goto(membersUrl);
  await clickAddMember(page);
  const memberDialog = page.getByRole('dialog').filter({ hasText: 'Añadir integrante' });
  await memberDialog.getByLabel('Nombre (obligatorio)').fill('Ana Viajera');
  await submitMemberModal(memberDialog);
  await expect(page.getByTestId('members-status')).toContainText('Ana Viajera añadido al viaje');

  // Aprobar Reservas y añadir una partida pagada por Viajero Balance (100 €).
  await page.goto(bookingsUrl);
  const gate = page.getByTestId('booking-gate');
  await gate.getByRole('button', { name: 'Aprobar y empezar a reservar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Aprobar igualmente' }).click();
  await expect(page.getByTestId('bookings-pill')).toContainText('Reservas en curso');

  await clickNewBooking(page);
  const bookingDialog = page.getByRole('dialog').filter({ hasText: 'Reserva de alojamiento' });
  await bookingDialog.getByLabel('Nombre / Proveedor (obligatorio)').fill('Hotel Centro');
  await bookingDialog.getByLabel('Costo real total').fill('100');
  await bookingDialog.locator('#booking-payer').selectOption({ label: 'Viajero Balance' });
  await bookingDialog.getByRole('button', { name: 'Guardar reserva' }).click();
  await expect(page.getByTestId('bookings-status')).toContainText('Reserva añadida');

  // Abrir Balance: 100,00 € real, 50,00 € pendiente (Ana Viajera paga a Viajero Balance).
  await page.goto(balanceUrl);
  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('bal-kpi-actual')).toContainText('100,00');
  await expect(page.getByTestId('bal-kpi-pending')).toContainText('50,00');
  await page.getByRole('tab', { name: 'Liquidar' }).click();
  const transferCard = page.getByTestId('transfer-card');
  await expect(transferCard).toContainText('Ana Viajera');
  await expect(transferCard).toContainText('Viajero Balance');

  // P26: Control de gastos.
  await page.getByRole('tab', { name: 'Control de gastos' }).click();
  await expect(page.getByTestId('control-actual-total')).toContainText('100,00');
  await expect(page.getByTestId('expense-row').filter({ hasText: 'Hotel Centro' })).toHaveCount(1);

  // Volver a Liquidar y abrir M05 desde la transferencia sugerida.
  await page.getByRole('tab', { name: 'Liquidar' }).click();
  await page.getByTestId('transfer-register-payment').click();
  const payDialog = page.getByRole('dialog').filter({ hasText: 'Registrar pago' });
  await expect(payDialog.locator('#payment-amount')).toHaveValue('50.00');

  await payDialog.locator('#payment-receipt').evaluate((el) => {
    const input = el as HTMLInputElement;
    const file = new File(
      ['%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n'],
      'comprobante.pdf',
      { type: 'application/pdf' },
    );
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await payDialog.getByTestId('payment-submit').click();

  await expect(page.getByTestId('settled-banner')).toContainText('¡Cuentas saldadas!');
  await expect(page.getByTestId('payment-row')).toHaveCount(1);

  // Persistencia tras recargar y vista del comprobante.
  await page.reload();
  await expect(page.getByTestId('settled-banner')).toContainText('¡Cuentas saldadas!');
  await page.getByTestId('payment-receipt-btn').click();
  const receiptDialog = page.getByRole('dialog').filter({ hasText: 'comprobante.pdf' });
  await expect(receiptDialog).toBeVisible();
  await receiptDialog.getByRole('button', { name: 'Cerrar' }).click();

  // D-21 / RN-63: eliminar pago pide confirmación; cancelar conserva y confirmar borra.
  await page.getByTestId('payment-delete-btn').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByTestId('payment-row')).toHaveCount(1);

  await page.getByTestId('payment-delete-btn').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar pago' }).click();
  await expect(page.getByTestId('payment-row')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('bal-kpi-pending')).toContainText('50,00');

  // D-48: fijar tasas propias del viaje.
  await page.getByTestId('balance-rates-btn').click();
  const ratesDialog = page.getByRole('dialog').filter({ hasText: 'Tasas de cambio del viaje' });
  await ratesDialog.locator('#rate-usd').fill('1.25');
  await ratesDialog.getByTestId('rates-submit').click();
  await expect(page.getByTestId('balance-subtitle')).toContainText('Tasas: trip-1');

  expect(errors).toEqual([]);
});

test('Gasto rápido con comprobante desde Balance incluso en borrador de Reservas', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await startAs(page, 'Viajero Rápido');
  await newTrip(page, 'Escapada Balance');
  const plannerUrl = page.url();
  const membersUrl = plannerUrl.replace(/\/planificador$/, '/planificador/integrantes');
  const balanceUrl = plannerUrl.replace(/\/planificador$/, '/balance');
  const bookingsUrl = plannerUrl.replace(/\/planificador$/, '/reservas');

  await page.goto(membersUrl);
  await clickAddMember(page);
  const memberDialog = page.getByRole('dialog').filter({ hasText: 'Añadir integrante' });
  await memberDialog.getByLabel('Nombre (obligatorio)').fill('Clara Prueba');
  await submitMemberModal(memberDialog);
  await expect(page.getByTestId('members-status')).toContainText('Clara Prueba añadido al viaje');

  // Con Reservas todavía en borrador, el botón «Añadir gasto» en Balance está habilitado.
  await page.goto(balanceUrl);
  await expect(page.getByTestId('balance-provisional-badge')).toBeVisible();
  const quickBtn = page.getByTestId('balance-quick-expense-btn');
  await expect(quickBtn).toBeEnabled();
  await quickBtn.click();

  const dialog = page.getByRole('dialog').filter({ hasText: 'Añadir gasto rápido' });
  await expect(dialog.getByTestId('quick-expense-draft-notice')).toBeVisible();
  await dialog.locator('#quick-expense-title').fill('Cena tapas');
  await dialog.locator('#quick-expense-amount').fill('60');
  await dialog.locator('#quick-expense-receipt').evaluate((el) => {
    const input = el as HTMLInputElement;
    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
      0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f,
      0x15, 0xc4, 0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00,
      0x01, 0x00, 0x00, 0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
      0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ]);
    const file = new File([pngBytes], 'cena.png', { type: 'image/png' });
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await dialog.locator('summary').click();
  await dialog.locator('#quick-expense-notes').fill('En Sevilla');
  await dialog.getByTestId('quick-expense-submit').click();

  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('bal-kpi-actual')).toContainText('60,00');

  await page.getByRole('tab', { name: 'Control de gastos' }).click();
  const expenseRow = page.getByTestId('expense-row').filter({ hasText: 'Cena tapas' });
  await expect(expenseRow).toHaveCount(1);
  await expenseRow.getByTestId('expense-receipt-btn').click();
  const preview = page.getByRole('dialog').filter({ hasText: 'cena.png' });
  await expect(preview.locator('img')).toBeVisible();
  await preview.getByRole('button', { name: 'Cerrar' }).click();

  // Persiste tras recargar y al aprobar Reservas aparece también allí con su comprobante.
  await page.reload();
  await page.getByRole('tab', { name: 'Control de gastos' }).click();
  await expect(page.getByTestId('expense-row').filter({ hasText: 'Cena tapas' })).toHaveCount(1);

  await page.goto(bookingsUrl);
  await page
    .getByTestId('booking-gate')
    .getByRole('button', { name: 'Aprobar y empezar a reservar' })
    .click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Aprobar igualmente' }).click();
  const bookingCard = page.getByTestId('booking-item').filter({ hasText: 'Cena tapas' });
  await expect(bookingCard).toHaveCount(1);
  await bookingCard.getByTestId('booking-receipt-btn').click();
  const bookingPreview = page.getByRole('dialog').filter({ hasText: 'cena.png' });
  await expect(bookingPreview.locator('img')).toBeVisible();
  await bookingPreview.getByRole('button', { name: 'Cerrar' }).click();

  expect(errors).toEqual([]);
});

test('Reparto desigual Por importes y Por partes desde Balance y edición en Reservas', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await startAs(page, 'Ana Reparto');
  await newTrip(page, 'Viaje Reparto Desigual');
  const plannerUrl = page.url();
  const membersUrl = plannerUrl.replace(/\/planificador$/, '/planificador/integrantes');
  const balanceUrl = plannerUrl.replace(/\/planificador$/, '/balance');
  const bookingsUrl = plannerUrl.replace(/\/planificador$/, '/reservas');

  await page.goto(membersUrl);
  await clickAddMember(page);
  const memberDialog = page.getByRole('dialog').filter({ hasText: 'Añadir integrante' });
  await memberDialog.getByLabel('Nombre (obligatorio)').fill('Bruno Reparto');
  await submitMemberModal(memberDialog);
  await expect(page.getByTestId('members-status')).toContainText('Bruno Reparto añadido al viaje');

  // 1. Gasto rápido de 100 € pagado por Ana, repartido Por importes (70 € Ana / 30 € Bruno).
  await page.goto(balanceUrl);
  await page.getByTestId('balance-quick-expense-btn').click();
  let dialog = page.getByRole('dialog').filter({ hasText: 'Añadir gasto rápido' });
  await dialog.locator('#quick-expense-title').fill('Hotel desigual');
  await dialog.locator('#quick-expense-amount').fill('100');
  await dialog.getByTestId('quick-expense-mode-exact').click();
  const exactInputs = dialog.locator('[data-testid^="quick-expense-exact-input-"]');
  await exactInputs.nth(0).fill('70');
  await exactInputs.nth(1).fill('30');
  await expect(dialog.getByTestId('split-exact-summary')).toContainText('Cuadra exacto');
  await dialog.getByTestId('quick-expense-submit').click();
  await expect(dialog).toHaveCount(0);

  // 2. Gasto rápido de 90 € pagado por Ana, repartido Por partes (2 partes Ana / 1 parte Bruno => 60 / 30).
  await page.getByTestId('balance-quick-expense-btn').click();
  dialog = page.getByRole('dialog').filter({ hasText: 'Añadir gasto rápido' });
  await dialog.locator('#quick-expense-title').fill('Cena partes');
  await dialog.locator('#quick-expense-amount').fill('90');
  await dialog.getByTestId('quick-expense-mode-shares').click();
  const shareInputs = dialog.locator('[data-testid^="quick-expense-share-input-"]');
  await shareInputs.nth(0).fill('2');
  await shareInputs.nth(1).fill('1');
  await dialog.getByTestId('quick-expense-submit').click();
  await expect(dialog).toHaveCount(0);

  // Liquidar: Bruno debe 30 + 30 = 60,00 € a Ana.
  const transferCard = page.getByTestId('transfer-card');
  await expect(transferCard).toContainText('Bruno Reparto');
  await expect(transferCard).toContainText('Ana Reparto');
  await expect(transferCard).toContainText('60,00');

  // Control de gastos muestra ambos desgloses y persiste tras recargar.
  await page.getByRole('tab', { name: 'Control de gastos' }).click();
  await expect(page.getByTestId('expense-row').filter({ hasText: 'Hotel desigual' })).toContainText(
    'Por importes:',
  );
  await expect(page.getByTestId('expense-row').filter({ hasText: 'Cena partes' })).toContainText(
    'Por partes:',
  );

  await page.reload();
  await page.getByRole('tab', { name: 'Control de gastos' }).click();
  await expect(page.getByTestId('expense-row').filter({ hasText: 'Cena partes' })).toContainText(
    'Por partes:',
  );

  // Aprobar Reservas y editar la partida verificando que conserva su modo Por partes y 2 / 1.
  await page.goto(bookingsUrl);
  await page
    .getByTestId('booking-gate')
    .getByRole('button', { name: 'Aprobar y empezar a reservar' })
    .click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Aprobar igualmente' }).click();

  const card = page.getByTestId('booking-item').filter({ hasText: 'Cena partes' });
  await expect(card.getByTestId('booking-payer')).toContainText('partes');
  await card.getByRole('button', { name: 'Editar Cena partes' }).click();
  const editDialog = page.getByRole('dialog').filter({ hasText: 'Gasto de comida' });
  await expect(editDialog.getByTestId('booking-split-mode-shares')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    editDialog.locator('[data-testid^="booking-split-share-input-"]').nth(0),
  ).toHaveValue('2');
  await editDialog.getByRole('button', { name: 'Guardar reserva' }).click();
  await expect(editDialog).toHaveCount(0);

  expect(errors).toEqual([]);
});

test('Ingresos y devoluciones desde Balance: saldos netos, Control de gastos y Reservas', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await startAs(page, 'Ana Devolucion');
  await newTrip(page, 'Viaje Devoluciones');
  const plannerUrl = page.url();
  const membersUrl = plannerUrl.replace(/\/planificador$/, '/planificador/integrantes');
  const balanceUrl = plannerUrl.replace(/\/planificador$/, '/balance');
  const bookingsUrl = plannerUrl.replace(/\/planificador$/, '/reservas');

  await page.goto(membersUrl);
  await clickAddMember(page);
  const memberDialog = page.getByRole('dialog').filter({ hasText: 'Añadir integrante' });
  await memberDialog.getByLabel('Nombre (obligatorio)').fill('Bruno Devolucion');
  await submitMemberModal(memberDialog);
  await expect(page.getByTestId('members-status')).toContainText(
    'Bruno Devolucion añadido al viaje',
  );

  // 1. Registrar un gasto real de 200 € pagado por Ana.
  await page.goto(balanceUrl);
  await page.getByTestId('balance-quick-expense-btn').click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Añadir gasto rápido' });
  await dialog.locator('#quick-expense-title').fill('Hotel Fianza');
  await dialog.locator('#quick-expense-amount').fill('200');
  await dialog.getByTestId('quick-expense-submit').click();
  await expect(dialog).toHaveCount(0);

  // 2. Registrar devolución de 50 € recibida por Ana.
  await page.getByTestId('balance-quick-expense-btn').click();
  await page
    .getByRole('dialog')
    .filter({ hasText: 'Añadir gasto rápido' })
    .getByTestId('quick-expense-dir-income')
    .click();
  const incomeDialog = page.getByRole('dialog').filter({ hasText: 'Añadir ingreso o devolución' });
  await incomeDialog.locator('#quick-expense-title').fill('Devolución fianza');
  await incomeDialog.locator('#quick-expense-amount').fill('50');
  await incomeDialog.getByTestId('quick-expense-submit').click();
  await expect(incomeDialog).toHaveCount(0);

  // Liquidar: Bruno debe 75,00 € a Ana (100 - 25).
  const transferCard = page.getByTestId('transfer-card');
  await expect(transferCard).toContainText('Bruno Devolucion');
  await expect(transferCard).toContainText('Ana Devolucion');
  await expect(transferCard).toContainText('75,00');

  // Resumen KPI: Gasto real 150,00 € y Devoluciones -50,00 €.
  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('bal-kpi-actual')).toContainText('150,00');
  await expect(page.getByTestId('bal-kpi-refunds')).toContainText('50,00');

  // Control de gastos muestra la insignia Ingreso / dev. y persiste tras recargar.
  await page.getByRole('tab', { name: 'Control de gastos' }).click();
  const refundRow = page.getByTestId('expense-row').filter({ hasText: 'Devolución fianza' });
  await expect(refundRow.getByTestId('expense-income-badge')).toBeVisible();
  await expect(refundRow).toContainText('Recibió: Ana Devolucion');

  await page.reload();
  await page.getByRole('tab', { name: 'Control de gastos' }).click();
  await expect(
    page.getByTestId('expense-row').filter({ hasText: 'Devolución fianza' }),
  ).toBeVisible();

  // En Reservas también se distingue la devolución y conserva el modo al editarla.
  await page.goto(bookingsUrl);
  await page
    .getByTestId('booking-gate')
    .getByRole('button', { name: 'Aprobar y empezar a reservar' })
    .click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Aprobar igualmente' }).click();

  const card = page.getByTestId('booking-item').filter({ hasText: 'Devolución fianza' });
  await expect(card.getByTestId('booking-income-badge')).toBeVisible();
  await card.getByRole('button', { name: 'Editar Devolución fianza' }).click();
  const editDialog = page.getByRole('dialog').filter({ hasText: 'Gasto de comida' });
  await expect(editDialog.getByTestId('booking-dir-income')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await editDialog.getByRole('button', { name: 'Guardar reserva' }).click();
  await expect(editDialog).toHaveCount(0);

  expect(errors).toEqual([]);
});

test('Más monedas (ADR-024): tasa propia de JPY, gasto en JPY y persistencia en Balance', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await startAs(page, 'Ana Yen');
  await newTrip(page, 'Viaje Japon');
  const plannerUrl = page.url();
  const membersUrl = plannerUrl.replace(/\/planificador$/, '/planificador/integrantes');
  const balanceUrl = plannerUrl.replace(/\/planificador$/, '/balance');

  await page.goto(membersUrl);
  await clickAddMember(page);
  const memberDialog = page.getByRole('dialog').filter({ hasText: 'Añadir integrante' });
  await memberDialog.getByLabel('Nombre (obligatorio)').fill('Bruno Yen');
  await submitMemberModal(memberDialog);
  await expect(page.getByTestId('members-status')).toContainText('Bruno Yen añadido al viaje');

  await page.goto(balanceUrl);

  // Abrir Tasas, desplegar otras monedas y fijar 1 EUR = 170 JPY.
  await page.getByTestId('balance-rates-btn').click();
  const ratesDialog = page.getByRole('dialog').filter({ hasText: 'Tasas de cambio del viaje' });
  await ratesDialog.getByTestId('rates-toggle-more').click();
  await ratesDialog.locator('#rate-jpy').fill('170');
  await ratesDialog.getByTestId('rates-submit').click();
  await expect(ratesDialog).toHaveCount(0);
  await expect(page.getByTestId('balance-subtitle')).toContainText('trip-1');

  // Registrar gasto de 17.000 JPY (= 100 EUR) pagado por Ana -> Bruno debe 50,00 € a Ana.
  await page.getByTestId('balance-quick-expense-btn').click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Añadir gasto rápido' });
  await dialog.locator('#quick-expense-title').fill('Shinkansen Tokio');
  await dialog.locator('#quick-expense-currency').selectOption('JPY');
  await dialog.locator('#quick-expense-amount').fill('17000');
  await dialog.getByTestId('quick-expense-submit').click();
  await expect(dialog).toHaveCount(0);

  const transferCard = page.getByTestId('transfer-card');
  await expect(transferCard).toContainText('Bruno Yen');
  await expect(transferCard).toContainText('Ana Yen');
  await expect(transferCard).toContainText('50,00');

  // Control de gastos muestra 17.000 JPY y persiste tras recargar.
  await page.getByRole('tab', { name: 'Control de gastos' }).click();
  const row = page.getByTestId('expense-row').filter({ hasText: 'Shinkansen Tokio' });
  await expect(row).toContainText('17.000');
  await expect(row).toContainText('JPY');

  await page.reload();
  await page.getByRole('tab', { name: 'Control de gastos' }).click();
  await expect(
    page.getByTestId('expense-row').filter({ hasText: 'Shinkansen Tokio' }),
  ).toContainText('JPY');

  // Al reabrir Tasas, JPY aparece directamente sin desplegar «Otras monedas».
  await page.getByTestId('balance-rates-btn').click();
  const reopenedRates = page.getByRole('dialog').filter({ hasText: 'Tasas de cambio del viaje' });
  await expect(reopenedRates.locator('#rate-jpy')).toHaveValue('170');
  await reopenedRates.getByRole('button', { name: 'Cancelar' }).click();

  expect(errors).toEqual([]);
});

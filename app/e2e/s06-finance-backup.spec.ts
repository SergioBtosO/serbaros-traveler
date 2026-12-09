import { expect, test, type Page } from '@playwright/test';
import { clickAddMember, clickNewBooking, submitMemberModal, submitTripModal } from './trip-modal';

/**
 * E2E de B2 · Respaldo de finanzas (ADR-005, D-46, D-48, D-50):
 * - pagos V1 (con recibo PDF), tasas propias del viaje y fondo común (aporte + cierre) salen en v6
 *   una sola vez (payload sin duplicar)
 * - importar como copia conserva los netos de Balance, los pagos con recibo, el fondo y las tasas
 * - abrir Balance en la copia no reconsume ni duplica nada
 */

interface BackupFile {
  readonly version: number;
  readonly trips: readonly {
    readonly id: string;
    readonly booking: {
      readonly payments: readonly unknown[];
      readonly fund: { readonly contributions: readonly unknown[] };
    };
    readonly v1?: {
      readonly finance?: {
        readonly payments: readonly {
          readonly id: string;
          readonly receipt: { readonly fileId: string } | null;
          readonly receiptData?: string;
        }[];
        readonly exchangeRates: unknown;
        readonly commonFund: unknown;
      } | null;
    };
  }[];
}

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

async function downloadBackup(page: Page): Promise<{ path: string; file: BackupFile }> {
  await page.goto('/respaldo');
  const attachments = page.getByLabel('Incluir portadas, fotos y recibos');
  await attachments.check();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar respaldo JSON' }).click();
  const path = (await (await download).path())!;
  await page.evaluate(() => {
    document.getElementById('e2e-backup-reader')?.remove();
    const input = document.createElement('input');
    input.type = 'file';
    input.id = 'e2e-backup-reader';
    document.body.append(input);
  });
  const reader = page.locator('#e2e-backup-reader');
  await reader.setInputFiles(path);
  const text = await reader.evaluate((el) => (el as HTMLInputElement).files![0]!.text());
  return { path, file: JSON.parse(text) as BackupFile };
}

test('respaldo v6 de finanzas: pagos con recibo, tasas y fondo se importan como copia sin duplicar', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await startAs(page, 'Viajera Finanzas');
  await newTrip(page, 'Finanzas respaldo');
  const plannerUrl = page.url();
  const membersUrl = plannerUrl.replace(/\/planificador$/, '/planificador/integrantes');
  const bookingsUrl = plannerUrl.replace(/\/planificador$/, '/reservas');
  const balanceUrl = plannerUrl.replace(/\/planificador$/, '/balance');

  // 1. Añadir segundo integrante.
  await page.goto(membersUrl);
  await clickAddMember(page);
  const memberDialog = page.getByRole('dialog').filter({ hasText: 'Añadir integrante' });
  await memberDialog.getByLabel('Nombre (obligatorio)').fill('Luis Finanzas');
  await submitMemberModal(memberDialog);
  await expect(page.getByTestId('members-status')).toContainText('Luis Finanzas añadido al viaje');

  // 2. Aprobar Reservas y añadir dos gastos: 100 € por Viajera Finanzas y 60 € por Fondo común.
  await page.goto(bookingsUrl);
  await page
    .getByTestId('booking-gate')
    .getByRole('button', { name: 'Aprobar y empezar a reservar' })
    .click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Aprobar igualmente' }).click();

  await clickNewBooking(page);
  let bookingDialog = page.getByRole('dialog').filter({ hasText: 'Reserva de alojamiento' });
  await bookingDialog.getByLabel('Nombre / Proveedor (obligatorio)').fill('Hotel Centro');
  await bookingDialog.getByLabel('Costo real total').fill('100');
  await bookingDialog.locator('#booking-payer').selectOption({ label: 'Viajera Finanzas' });
  await bookingDialog.getByRole('button', { name: 'Guardar reserva' }).click();
  await expect(page.getByTestId('bookings-status')).toContainText('Reserva añadida');

  await clickNewBooking(page);
  bookingDialog = page.getByRole('dialog').filter({ hasText: 'Reserva de alojamiento' });
  await bookingDialog.getByLabel('Nombre / Proveedor (obligatorio)').fill('Excursión');
  await bookingDialog.getByLabel('Costo real total').fill('60');
  await bookingDialog.locator('#booking-payer').selectOption({ label: 'Fondo común' });
  await bookingDialog.getByRole('button', { name: 'Guardar reserva' }).click();
  await expect(page.getByTestId('bookings-status')).toContainText('Reserva añadida');

  // 3. En Balance: aportar al fondo (100 €), cerrarlo, fijar tasas propias y registrar un pago parcial con PDF.
  await page.goto(balanceUrl);
  await page.getByRole('tab', { name: 'Fondo común' }).click();
  await page
    .getByTestId('fund-contribute-btn')
    .or(page.getByRole('button', { name: 'Aporte', exact: true }))
    .filter({ visible: true })
    .first()
    .click();
  const contribDialog = page.getByRole('dialog').filter({ hasText: 'Aportar al fondo común' });
  await contribDialog.locator('#fund-contrib-member').selectOption({ label: 'Viajera Finanzas' });
  await contribDialog.locator('#fund-contrib-amount').fill('100');
  await contribDialog.getByTestId('fund-contrib-submit').click();
  await expect(contribDialog).toHaveCount(0);
  await page.getByTestId('fund-toggle-close-btn').click();
  await expect(page.getByTestId('fund-status-badge')).toHaveText('Cerrado');

  await page.getByRole('tab', { name: 'Liquidar' }).click();
  await page.getByTestId('balance-rates-btn').click();
  const ratesDialog = page.getByRole('dialog').filter({ hasText: 'Tasas de cambio del viaje' });
  await ratesDialog.locator('#rate-usd').fill('1.2');
  await ratesDialog.locator('#rate-cop').fill('4800');
  await ratesDialog.getByTestId('rates-submit').click();
  await expect(ratesDialog).toHaveCount(0);

  await page.getByTestId('transfer-register-payment').click();
  const payDialog = page.getByRole('dialog').filter({ hasText: 'Registrar pago' });
  await payDialog.locator('#payment-amount').fill('30');
  await payDialog.locator('#payment-receipt').evaluate((el) => {
    const input = el as HTMLInputElement;
    const file = new File(
      ['%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n'],
      'recibo-b2.pdf',
      { type: 'application/pdf' },
    );
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await payDialog.getByTestId('payment-submit').click();
  await expect(page.getByTestId('payment-row')).toHaveCount(1);

  await page.getByRole('tab', { name: 'Resumen' }).click();
  const actualBefore = await page.getByTestId('bal-kpi-actual').innerText();
  const pendingBefore = await page.getByTestId('bal-kpi-pending').innerText();
  const fundBefore = await page.getByTestId('bal-kpi-fund').innerText();

  // 4. Descargar respaldo v6 con adjuntos e importar como copia.
  const first = await downloadBackup(page);
  expect(first.file.version).toBe(6);
  const [orig] = first.file.trips;
  expect(orig!.v1?.finance?.payments).toHaveLength(1);
  expect(orig!.v1?.finance?.payments[0]?.receiptData).toMatch(/^data:application\/pdf;base64,/);
  expect(orig!.v1?.finance?.exchangeRates).not.toBeNull();
  expect(orig!.v1?.finance?.commonFund).not.toBeNull();
  expect(orig!.booking.payments).toEqual([]);
  expect(orig!.booking.fund.contributions).toEqual([]);

  await page.getByLabel('Archivo JSON (máximo 50 MB)').setInputFiles(first.path);
  await expect(page.getByTestId('import-preview')).toBeVisible();
  await page.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect(page.getByText(/Importación completada/)).toBeVisible();

  const second = await downloadBackup(page);
  expect(second.file.trips).toHaveLength(2);
  const copy = second.file.trips.find((t) => t.id !== orig!.id)!;
  expect(copy.v1?.finance?.payments).toHaveLength(1);

  // 5. Abrir Balance de la copia: mismos KPIs, pago con su recibo, fondo cerrado y tasas propias.
  await page.goto(`/viajes/${copy.id}/balance`);
  await expect(page.getByTestId('payment-row')).toHaveCount(1);

  await page.getByTestId('payment-receipt-btn').click();
  const receiptDialog = page.getByRole('dialog').filter({ hasText: 'recibo-b2.pdf' });
  await expect(receiptDialog).toBeVisible();
  await receiptDialog.getByRole('button', { name: 'Cerrar' }).click();

  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('bal-kpi-actual')).toHaveText(actualBefore);
  await expect(page.getByTestId('bal-kpi-pending')).toHaveText(pendingBefore);
  await expect(page.getByTestId('bal-kpi-fund')).toHaveText(fundBefore);

  await page.getByRole('tab', { name: 'Fondo común' }).click();
  await expect(page.getByTestId('fund-status-badge')).toHaveText('Cerrado');
  await expect(page.getByTestId('fund-contribution-row')).toHaveCount(1);

  await page.getByRole('tab', { name: 'Liquidar' }).click();
  await page.getByTestId('balance-rates-btn').click();
  const copyRatesDialog = page.getByRole('dialog').filter({ hasText: 'Tasas de cambio del viaje' });
  await expect(copyRatesDialog.locator('#rate-usd')).toHaveValue('1.2');
  await expect(copyRatesDialog.locator('#rate-cop')).toHaveValue('4800');
  await copyRatesDialog.getByRole('button', { name: 'Cancelar' }).click();

  expect(errors).toEqual([]);
});

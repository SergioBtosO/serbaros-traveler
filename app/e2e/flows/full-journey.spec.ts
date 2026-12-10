import { expect, test, type Page } from '@playwright/test';
import { waitForSwPrecache } from '../sw-precache';
import { clickAddMember, clickNewBooking, submitMemberModal, submitTripModal } from '../trip-modal';

test.use({ serviceWorkers: 'allow' });

async function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(
        `CSP: ${e.violatedDirective} bloqueó ${e.blockedURI || '(inline)'} en ${e.sourceFile}:${e.lineNumber}`,
      );
    });
  });
  return problems;
}

async function openTripExportMenu(page: Page) {
  const trigger = page.getByTestId('trip-export-trigger').filter({ visible: true }).first();
  if (await trigger.isVisible()) {
    await trigger.click();
    return;
  }
  await page
    .getByRole('button', { name: 'Acciones del viaje' })
    .filter({ visible: true })
    .first()
    .click();
}

async function startAs(page: Page, name: string) {
  if (!page.url().endsWith('/bienvenida')) {
    await page.goto('/');
  }
  await expect(page).toHaveURL(/\/bienvenida$/, { timeout: 10_000 });
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill(name);
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
}

async function attachSyntheticPng(page: Page, selector: string) {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 120;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(0, 0, 160, 120);
    return canvas.toDataURL('image/png');
  });
  const base64 = dataUrl.split(',')[1]!;
  await page.locator(selector).evaluate((el, b64) => {
    const input = el as HTMLInputElement;
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const file = new File([bytes], 'recuerdo.png', { type: 'image/png' });
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, base64);
}

async function preloadSwAndChunks(page: Page) {
  // 1. Primera carga y activación del Service Worker antes de visitar los chunks diferidos.
  await startAs(page, 'Precarga SW');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

  // 2. Recorrer las rutas diferidas con el SW ya controlando para que cachee sus chunks.
  await page.goto('/viajes/nuevo');
  const modal = page.getByRole('dialog');
  await modal.getByLabel('Título del viaje').fill('Viaje Precarga');
  await submitTripModal(modal, 'Iniciar viaje');
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
  const base = page.url().replace(/\/planificador$/, '');

  await page.goto(`${base}/planificador/integrantes`);
  await expect(page.getByRole('button', { name: 'Campos' })).toBeVisible();

  await page.goto(`${base}/planificador/presupuesto`);
  await expect(page.getByText(/Por persona|Estilo de viaje|Presupuesto/i).first()).toBeVisible();

  await page.goto(`${base}/reservas`);
  await expect(page.getByTestId('booking-gate')).toBeVisible();

  await page.goto(`${base}/agenda`);
  await expect(page.getByTestId('agenda-title')).toBeVisible();

  await page.goto(`${base}/balance`);
  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('bal-kpi-actual')).toBeVisible();

  await page.goto(`${base}/planificador/mapa`);
  await expect(page.getByTestId('world-map').locator('[data-country]')).toHaveCount(177, {
    timeout: 15000,
  });
  await page.goto(`${base}/planificador`);
  await page.getByLabel('Buscar ciudad').fill('madr');
  await page
    .getByTestId('city-results')
    .getByRole('button', { name: /Madrid/ })
    .first()
    .click();
  await expect(page.getByTestId('planner-status')).toContainText('Madrid añadida');
  // Precargar los chunks diferidos de exportación (SafeHtmlReportRenderer / D3MapImageRenderer).
  await openTripExportMenu(page);
  const docDl = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Word/ }).click();
  await docDl;

  await openTripExportMenu(page);
  const pngDl = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Mapa \(PNG\)/ }).click();
  await pngDl;

  await page.goto('/respaldo');

  // 3. Limpiar datos de precarga manteniendo el SW activo y /bienvenida visitada.
  await page.getByRole('button', { name: 'Borrar todos los datos' }).click();
  await page.getByTestId('confirm-dialog-ok').click();
  await expect(page).toHaveURL(/\/bienvenida$/);
  await expect(page.getByPlaceholder('¿Cómo te llamas?').first()).toBeVisible();
}

async function runFullJourney(page: Page) {
  // 1. Onboarding y alta de viaje.
  await startAs(page, 'Viajera Integral');
  await page.goto('/viajes/nuevo');
  const tripModal = page
    .getByRole('dialog')
    .filter({ hasText: 'Cuéntanos lo esencial para comenzar' });
  await tripModal.getByLabel('Título del viaje').fill('Expedición Integrada');
  await submitTripModal(tripModal, 'Iniciar viaje');
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
  const plannerUrl = page.url();
  const base = plannerUrl.replace(/\/planificador$/, '');

  // 2. Planner: país, paradas (lista local), integrante con PII sintética y presupuesto.
  await page.goto(`${base}/planificador/mapa`);
  await expect(page.getByTestId('world-map').locator('[data-country]')).toHaveCount(177, {
    timeout: 15000,
  });
  await page.goto(`${base}/planificador`);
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

  await page.goto(`${base}/planificador/integrantes`);
  await clickAddMember(page);
  const memberDialog = page.getByRole('dialog').filter({ hasText: 'Añadir integrante' });
  await memberDialog.getByLabel('Nombre (obligatorio)').fill('Carlos Ruta');
  await memberDialog.getByText('Datos opcionales').click();
  await memberDialog.getByLabel('Correo electrónico (opcional)').fill('carlos@example.com');
  await memberDialog.getByLabel('Ciudad (opcional)').fill('Ciudadsecreta');
  await submitMemberModal(memberDialog);
  await expect(page.getByTestId('members-status')).toContainText('Carlos Ruta añadido al viaje');

  await page.goto(`${base}/planificador/presupuesto`);
  await expect(page.getByText(/Por persona|Estilo de viaje|Presupuesto/i).first()).toBeVisible();

  // 3. Reservas: aprobar puerta y registrar gasto individual (120 €) y del fondo (60 €).
  await page.goto(`${base}/reservas`);
  await page
    .getByTestId('booking-gate')
    .getByRole('button', { name: 'Aprobar y empezar a reservar' })
    .click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Aprobar igualmente' }).click();
  await expect(page.getByTestId('bookings-pill')).toContainText('Reservas en curso');

  await clickNewBooking(page);
  let bookingDialog = page.getByRole('dialog').filter({ hasText: 'Reserva de alojamiento' });
  await bookingDialog.getByLabel('Nombre / Proveedor (obligatorio)').fill('Hotel Central');
  await bookingDialog.getByLabel('Costo real total').fill('120');
  await bookingDialog.locator('#booking-payer').selectOption({ label: 'Viajera Integral' });
  await bookingDialog.getByRole('button', { name: 'Guardar reserva' }).click();
  await expect(bookingDialog).toHaveCount(0);
  await expect(page.getByTestId('bookings-status')).toContainText('Reserva añadida');

  await clickNewBooking(page);
  bookingDialog = page.getByRole('dialog').filter({ hasText: 'Reserva de alojamiento' });
  await bookingDialog.getByLabel('Nombre / Proveedor (obligatorio)').fill('Tren Conjunto');
  await bookingDialog.getByLabel('Costo real total').fill('60');
  await bookingDialog.locator('#booking-payer').selectOption({ label: 'Fondo común' });
  await bookingDialog.getByRole('button', { name: 'Guardar reserva' }).click();
  await expect(bookingDialog).toHaveCount(0);
  await expect(page.getByTestId('bookings-status')).toContainText('Reserva añadida');

  // 4. Agenda con foto PNG.
  await page.goto(`${base}/agenda`);
  await expect(page.getByTestId('agenda-day-items')).toContainText('Alojamiento en Madrid');
  await page.getByRole('button', { name: 'Calificar Alojamiento en Madrid' }).first().click();
  const rateDialog = page.getByRole('dialog', { name: /Calificar: Alojamiento en Madrid/ });
  await attachSyntheticPng(page, '#experience-photo');
  await expect(rateDialog.getByRole('status')).toHaveText('Foto guardada.');
  await rateDialog.getByRole('button', { name: 'Cancelar' }).click();

  // 5. Pagos y Fondo común → Balance que cuadra.
  await page.goto(`${base}/balance`);
  await page.getByRole('tab', { name: 'Fondo común' }).click();
  await page
    .getByTestId('fund-contribute-btn')
    .or(page.getByRole('button', { name: 'Aporte', exact: true }))
    .filter({ visible: true })
    .first()
    .click();
  const contribDialog = page.getByRole('dialog').filter({ hasText: 'Aportar al fondo común' });
  await contribDialog.locator('#fund-contrib-member').selectOption({ label: 'Carlos Ruta' });
  await contribDialog.locator('#fund-contrib-amount').fill('100');
  await contribDialog.getByTestId('fund-contrib-submit').click();
  await expect(contribDialog).toHaveCount(0);
  await expect(page.getByTestId('fund-available')).toContainText('40,00');

  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('bal-kpi-actual')).toContainText('180,00');
  await expect(page.getByTestId('bal-kpi-fund')).toContainText('40,00');
  await expect(page.getByTestId('bal-kpi-pending')).toContainText('30,00');

  await page.getByRole('tab', { name: 'Liquidar' }).click();
  await page.getByTestId('transfer-register-payment').click();
  const payDialog = page.getByRole('dialog').filter({ hasText: 'Registrar pago' });
  await payDialog.locator('#payment-amount').fill('10');
  await payDialog.getByTestId('payment-submit').click();
  await expect(page.getByTestId('payment-row')).toHaveCount(1);

  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('bal-kpi-pending')).toContainText('20,00');

  const actualBefore = await page.getByTestId('bal-kpi-actual').innerText();
  const pendingBefore = await page.getByTestId('bal-kpi-pending').innerText();
  const fundBefore = await page.getByTestId('bal-kpi-fund').innerText();

  // 6. Exportar informe Word, HTML y PNG del mapa (sin PII).
  await openTripExportMenu(page);
  const docDl = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Word/ }).click();
  const docPath = await (await docDl).path();
  expect(docPath).toBeTruthy();

  await openTripExportMenu(page);
  const htmlDl = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Página web/ }).click();
  const htmlPath = await (await htmlDl).path();
  expect(htmlPath).toBeTruthy();

  await openTripExportMenu(page);
  const pngDl = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Mapa \(PNG\)/ }).click();
  const pngPath = await (await pngDl).path();
  expect(pngPath).toBeTruthy();

  // 7. Respaldo → borrar todo → restaurar → mismos netos.
  await page.goto('/respaldo');
  const backupDl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar respaldo completo' }).click();
  const backupPath = (await (await backupDl).path())!;

  await page.getByRole('button', { name: 'Borrar todos los datos' }).click();
  await page.getByTestId('confirm-dialog-ok').click();
  await expect(page).toHaveURL(/\/bienvenida$/);

  await startAs(page, 'Viajera Restaurada');
  await page.goto('/respaldo');
  await page.getByLabel('Archivo JSON (máximo 50 MB)').setInputFiles(backupPath);
  await expect(page.getByTestId('import-preview')).toBeVisible();
  await page.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect(page.getByText(/Importación completada/)).toBeVisible();

  await page.goto('/viajes');
  const card = page
    .locator('[data-trip-id]')
    .filter({ has: page.getByRole('heading', { name: 'Expedición Integrada', exact: true }) });
  await expect(card).toBeVisible();
  const tripId = await card.getAttribute('data-trip-id');

  await page.goto(`/viajes/${tripId}/balance`);
  await expect(page.getByTestId('payment-row')).toHaveCount(1);
  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('bal-kpi-actual')).toHaveText(actualBefore);
  await expect(page.getByTestId('bal-kpi-pending')).toHaveText(pendingBefore);
  await expect(page.getByTestId('bal-kpi-fund')).toHaveText(fundBefore);
}

test('TV1-039a: recorrido completo integrado online (escritorio y móvil)', async ({ page }) => {
  test.setTimeout(90_000);
  const problems = await watch(page);
  await page.goto('/');
  await waitForSwPrecache(page);
  await runFullJourney(page);
  expect(problems).toEqual([]);
});

test('TV1-039a: recorrido completo integrado offline tras precarga del SW', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  const problems = await watch(page);
  await page.goto('/');
  await waitForSwPrecache(page);
  await preloadSwAndChunks(page);

  await context.setOffline(true);
  await runFullJourney(page);
  await context.setOffline(false);

  expect(problems).toEqual([]);
});

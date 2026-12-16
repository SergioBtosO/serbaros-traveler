import { expect, test, type Page } from '@playwright/test';
import { advanceTripModalOnMobile, submitTripModal } from './trip-modal';

/**
 * E2E del presupuesto estimado (TV1-030, PR 1, P13): la subpestaña «Presupuesto» del Planificador con
 * el resumen por persona de la ruta en edición, el estilo, la moneda, una tarifa personalizada que
 * sobrevive a la recarga y «Restablecer». Datos sintéticos, sin PII real; la búsqueda usa la lista
 * local de ciudades populares (sin tráfico a Nominatim).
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

test('TV1-030: presupuesto por persona, estilo, moneda y tarifa personalizada', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startAs(page, 'Viajera Presupuesto');
  await newTrip(page, 'Presupuesto de prueba');
  const status = page.getByTestId('planner-status');

  // Ruta: Madrid (2 n) → Valencia (2 n).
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

  await page
    .getByRole('navigation', { name: 'Secciones del Planificador' })
    .getByRole('link', { name: 'Presupuesto' })
    .click();
  await expect(page).toHaveURL(/\/planificador\/presupuesto$/);
  await expect(page.getByRole('link', { name: 'Presupuesto' })).toHaveAttribute(
    'aria-current',
    'page',
  );

  // Estándar: Madrid 85 €/n (tabla de ciudad) y Valencia 75 €/n (tabla de España); 5 días de comida.
  const summary = page.getByTestId('budget-summary');
  await expect(page.getByTestId('budget-lodging-nights')).toHaveText('4 noches');
  await expect(summary).toContainText('5 días');
  await expect(summary).toContainText('1 tramo');
  await expect(page.getByTestId('budget-lodging')).toHaveText('320,00\u00a0€');
  await expect(page.getByRole('button', { name: 'Estándar' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // Filas compactas: noches y días de comida; el editor se despliega al tocar la fila.
  await expect(
    page.getByTestId('budget-stop-1').getByTitle('2 noches · 3 días de comida'),
  ).toBeVisible();
  await expect(page.getByLabel('Hospedaje por noche en Valencia')).toHaveCount(0);
  const standard = await page.getByTestId('budget-total').innerText();

  // Confort sube el total; en USD se muestra con «$».
  await page.getByRole('button', { name: 'Confort' }).click();
  await expect(page.getByRole('button', { name: 'Confort' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByTestId('budget-total')).not.toHaveText(standard);
  await page.getByLabel('Moneda del presupuesto').selectOption('USD');
  await expect(page.getByTestId('budget-total')).toHaveText(/^\s*[\d.]+,\d{2}\s+US\$\s*$/);
  await page.getByLabel('Moneda del presupuesto').selectOption('EUR');
  await expect(page.getByRole('button', { name: 'Estándar' })).toBeVisible();
  await page.getByRole('button', { name: 'Estándar' }).click();
  await expect(page.getByTestId('budget-total')).toHaveText(standard);

  // Una tarifa personalizada en Valencia (50 €/n) cambia el hospedaje y sobrevive a la recarga.
  await expect(page.getByTestId('budget-reset')).toHaveCount(0);
  await page.getByTestId('budget-expand-all').click();
  const valenciaHotel = page.getByLabel('Hospedaje por noche en Valencia');
  await valenciaHotel.fill('50');
  await valenciaHotel.press('Tab');
  await expect(page.getByTestId('budget-lodging')).toHaveText('270,00\u00a0€');
  await expect(page.getByTestId('budget-stop-1')).toContainText('personalizada');

  // En el móvil, el desglose cabe en el ancho (sin scroll horizontal).
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()?.width ?? 0,
  );
  await page.screenshot({ path: test.info().outputPath('presupuesto.png'), fullPage: true });

  await page.reload();
  await page.getByTestId('budget-expand-all').click();
  await expect(page.getByLabel('Hospedaje por noche en Valencia')).toHaveValue('50');
  await expect(page.getByTestId('budget-lodging')).toHaveText('270,00\u00a0€');

  await page.getByRole('button', { name: 'Restablecer (1)' }).click();
  await expect(page.getByTestId('budget-lodging')).toHaveText('320,00\u00a0€');
  await expect(page.getByTestId('budget-total')).toHaveText(standard);
  await expect(page.getByLabel('Hospedaje por noche en Valencia')).toHaveValue('');

  // «🏠 Casa 0 €» en Valencia: el hospedaje queda en 0 y se conserva al cambiar de estilo.
  await page.getByRole('button', { name: 'Casa 0 € en Valencia' }).click();
  await expect(page.getByTestId('budget-lodging')).toHaveText('170,00\u00a0€');
  await expect(page.getByTestId('budget-lodging-nights')).toHaveText(/2\s+pago\s*·\s*2\s+casa/);
  await expect(page.getByTestId('budget-free-toggle')).toContainText('Casa 0 € (1)');
  await page.getByRole('button', { name: 'Confort' }).click();
  await expect(page.getByLabel('Hospedaje por noche en Valencia')).toHaveValue('0');
  await page.getByRole('button', { name: 'Restablecer (1)' }).click();
  await expect(page.getByTestId('budget-free-toggle')).toContainText('Casa 0 € (0)');

  expect(errors).toEqual([]);
});

test('TV1-030: total del grupo, meta de grupo, conversión de la meta (D-33) y dashboard', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startAs(page, 'Viajera Meta');
  await newTrip(page, 'Meta de prueba');
  const status = page.getByTestId('planner-status');
  await page.getByLabel('Buscar ciudad').fill('madr');
  await page
    .getByTestId('city-results')
    .getByRole('button', { name: /Madrid/ })
    .first()
    .click();
  await expect(status).toContainText('Madrid añadida');

  await page
    .getByRole('navigation', { name: 'Secciones del Planificador' })
    .getByRole('link', { name: 'Presupuesto' })
    .click();
  // Madrid, 2 noches en Estándar: 2 × 85 € + 3 días × 40 € = 290 €. Quien crea el viaje es su único integrante, confirmado: el grupo
  // es 1 persona (D-01).
  await expect(page.getByTestId('budget-total')).toHaveText('290,00\u00a0€');
  await expect(page.getByTestId('budget-group')).toContainText('Total grupo (1 confirmado)');
  await expect(page.getByTestId('budget-group-total')).toHaveText('290,00\u00a0€');
  await expect(page.getByTestId('budget-goal-empty')).toContainText('Sin meta de presupuesto');
  // Decisión del PO al cerrar S04: Presupuesto avisa de que Inicio usa la ruta de agenda.
  await expect(page.getByTestId('budget-dashboard-note')).toContainText('ruta de agenda');

  // Meta de grupo de 3000 € desde «Editar viaje»; al cerrar el modal se ve en el presupuesto.
  const modal = page.getByRole('dialog').filter({ hasText: 'Editar tu viaje' });
  await page.getByText('Cómo se calculan las tarifas y la moneda').click();
  await page.getByRole('link', { name: '«Editar viaje»' }).click();
  await expect(modal).toBeVisible();
  await advanceTripModalOnMobile(modal);
  await modal.getByRole('radio', { name: 'Por grupo' }).click();
  await modal.getByLabel('Importe').fill('3000');
  await modal.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.getByTestId('budget-goal-label')).toHaveText('Meta del grupo (1 pers.)');
  // 290 € de 3000 €: 9,67 % → 10 %.
  await expect(page.getByTestId('budget-goal-values')).toHaveText(
    '3.000,00\u00a0€ · 10 % (+2.710,00\u00a0€)',
  );
  await expect(page.getByTestId('budget-goal-note')).toContainText('Disponible dentro de tu meta');

  // D-33: al cambiar la moneda base, la meta en EUR se convierte y se avisa del nuevo importe.
  await page.getByRole('link', { name: '«Editar viaje»' }).click();
  await expect(modal).toBeVisible();
  await advanceTripModalOnMobile(modal);
  await modal.getByRole('combobox', { name: 'Moneda base' }).click();
  await page.getByRole('option', { name: 'USD', exact: true }).click();
  await modal.getByRole('button', { name: 'Guardar cambios' }).click();
  const notice = modal.getByTestId('trip-currency-notice');
  await expect(notice).toContainText('La meta pasa de 3.000,00\u00a0€ a 3.240,00\u00a0US$');
  await expect(notice).toContainText('legacy-2026-11');
  await modal.getByRole('button', { name: 'Entendido' }).click();
  await expect(modal).toHaveCount(0);
  // El presupuesto sigue en EUR: 3240 $ vuelven a ser 3000 €.
  await expect(page.getByTestId('budget-goal-values')).toContainText('3.000,00\u00a0€ ·');

  // «Editar meta» en línea: cambia el importe (en la moneda del presupuesto) sin abrir el modal.
  await page.getByRole('button', { name: 'Editar meta' }).click();
  await page.locator('#budget-goal-input').fill('580');
  await page.getByRole('button', { name: 'Guardar la meta' }).click();
  await expect(page.getByTestId('budget-goal-values')).toHaveText(
    '580,00\u00a0€ · 50 % (+290,00\u00a0€)',
  );

  // Dashboard: coste estimado por persona y del grupo, en EUR y con la ruta de agenda (legacy
  // computeTripMetricsEur); antes de TV1-030 salía 0.
  await page.goto('/');
  await expect(page.getByText('Por persona').locator('..')).toContainText(/313,20\s+US\$/);
  await expect(page.getByText('Grupo (×1)').locator('..')).toContainText(/313,20\s+US\$/);

  expect(errors).toEqual([]);
});

test('Quitar una parada en Rutas y abrir Presupuesto al instante no muestra la parada eliminada', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startAs(page, 'Viajera Sincro');
  await newTrip(page, 'Viaje sin fantasmas');

  const status = page.getByTestId('planner-status');
  for (const [query, city] of [
    ['madr', /Madrid/],
    ['barc', /Barcelona/],
  ] as const) {
    await page.getByLabel('Buscar ciudad').fill(query);
    await page.getByTestId('city-results').getByRole('button', { name: city }).first().click();
    await expect(status).toContainText('añadida');
  }

  // Quitar Madrid y pasar de inmediato a Presupuesto sin esperar al aviso de guardado.
  await page.getByRole('button', { name: 'Quitar Madrid' }).click();
  await page
    .getByRole('navigation', { name: 'Secciones del Planificador' })
    .getByRole('link', { name: 'Presupuesto' })
    .click();

  await expect(page.getByTestId('budget-subtitle')).toContainText('1 parada');
  await expect(page.getByTestId('budget-stop-0')).toContainText('Barcelona');
  await expect(page.locator('[data-testid^="budget-stop-"]', { hasText: 'Madrid' })).toHaveCount(0);

  expect(errors).toEqual([]);
});

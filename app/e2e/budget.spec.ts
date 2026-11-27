import { expect, test, type Page } from '@playwright/test';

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
  await expect(page.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
}

async function newTrip(page: Page, title: string) {
  await page.goto('/viajes');
  await page.getByRole('main').getByRole('button', { name: 'Nuevo viaje', exact: true }).click();
  const modal = page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });
  await modal.getByLabel('Título del viaje').fill(title);
  await modal.getByRole('button', { name: 'Iniciar viaje' }).click();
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
  await expect(summary).toContainText('Hospedaje (4n)');
  await expect(summary).toContainText('Comida (5d)');
  await expect(summary).toContainText('1 tramo');
  await expect(page.getByTestId('budget-lodging')).toHaveText('€320,00');
  await expect(page.getByRole('button', { name: 'Estándar' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByTestId('budget-stop-1')).toContainText('2 noches · 3 días de comida');
  const standard = await page.getByTestId('budget-total').innerText();

  // Confort sube el total; en USD se muestra con «$».
  await page.getByRole('button', { name: 'Confort' }).click();
  await expect(page.getByRole('button', { name: 'Confort' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByTestId('budget-total')).not.toHaveText(standard);
  await page.getByLabel('Moneda del presupuesto').selectOption('USD');
  await expect(page.getByTestId('budget-total')).toHaveText(/^\s*\$\d+,\d{2}\s*$/);
  await page.getByLabel('Moneda del presupuesto').selectOption('EUR');
  await page.getByRole('button', { name: 'Estándar' }).click();
  await expect(page.getByTestId('budget-total')).toHaveText(standard);

  // Una tarifa personalizada en Valencia (50 €/n) cambia el hospedaje y sobrevive a la recarga.
  await expect(page.getByRole('button', { name: 'Restablecer' })).toBeDisabled();
  const valenciaHotel = page.getByLabel('Hotel por noche en Valencia');
  await valenciaHotel.fill('50');
  await valenciaHotel.press('Tab');
  await expect(page.getByTestId('budget-lodging')).toHaveText('€270,00');
  await expect(page.getByTestId('budget-stop-1')).toContainText('personalizada');

  // En el móvil, el desglose cabe en el ancho (sin scroll horizontal).
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()?.width ?? 0,
  );
  await page.screenshot({ path: test.info().outputPath('presupuesto.png'), fullPage: true });

  await page.reload();
  await expect(page.getByLabel('Hotel por noche en Valencia')).toHaveValue('50');
  await expect(page.getByTestId('budget-lodging')).toHaveText('€270,00');

  await page.getByRole('button', { name: 'Restablecer' }).click();
  await expect(page.getByTestId('budget-lodging')).toHaveText('€320,00');
  await expect(page.getByTestId('budget-total')).toHaveText(standard);
  await expect(page.getByLabel('Hotel por noche en Valencia')).toHaveValue('');

  expect(errors).toEqual([]);
});

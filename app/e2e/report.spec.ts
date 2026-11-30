import { expect, test, type Download, type Page } from '@playwright/test';

async function readDownloadBytes(download: Download): Promise<Uint8Array> {
  const stream = await download.createReadStream();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const bytes = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
    chunks.push(bytes);
    total += bytes.length;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/**
 * E2E de Informes y PNG del mapa (TV1-037, INF-1..5, D-49, D1c-7):
 * - usa siempre la **ruta de agenda**, aunque la ruta en edición esté vacía (D-49)
 * - descarga Word (.doc HTML con BOM), HTML y PNG del mapa desde el menú «Exportar»
 * - abre la vista de impresión PDF (`imprimir/viajes/:tripId`) sin violaciones CSP ni errores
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

test('TV1-037: exportar Word, HTML, PNG y abrir PDF usando la ruta de agenda (D-49)', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await startAs(page, 'Viajera Informes');
  await newTrip(page, 'Informe <Seguro> 2027');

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

  // D-49: creamos una segunda ruta vacía para editar; la ruta de agenda sigue siendo la 1.ª.
  await page.getByRole('button', { name: 'Ruta vacía' }).click();
  await expect(page.getByTestId('planner-status')).toContainText('Ruta');

  const exportTrigger = page.getByTestId('trip-export-trigger');

  // 1. Word (.doc HTML con BOM)
  await exportTrigger.click();
  const docDl = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Word/ }).click();
  const docFile = await docDl;
  expect(docFile.suggestedFilename()).toMatch(/^serbaros-traveler-informe-\d{4}-\d{2}-\d{2}\.doc$/);
  const docContent = new TextDecoder('utf-8', { ignoreBOM: true }).decode(
    await readDownloadBytes(docFile),
  );
  expect(docContent.startsWith('\uFEFF')).toBe(true);
  expect(docContent).toContain('Informe &lt;Seguro&gt; 2027');
  expect(docContent).toContain('Madrid');
  expect(docContent).toContain('Valencia');

  // 2. HTML
  await exportTrigger.click();
  const htmlDl = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Página web/ }).click();
  const htmlFile = await htmlDl;
  expect(htmlFile.suggestedFilename()).toMatch(
    /^serbaros-traveler-informe-\d{4}-\d{2}-\d{2}\.html$/,
  );

  // 3. Mapa (PNG)
  await exportTrigger.click();
  const pngDl = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Mapa \(PNG\)/ }).click();
  const pngFile = await pngDl;
  expect(pngFile.suggestedFilename()).toMatch(/^serbaros-traveler-mapa-\d{4}-\d{2}-\d{2}\.png$/);
  const pngBytes = await readDownloadBytes(pngFile);
  expect(Array.from(pngBytes.subarray(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);

  // 4. PDF (imprimir)
  await exportTrigger.click();
  await page.getByRole('menuitem', { name: /PDF/ }).click();
  await expect(page).toHaveURL(/\/imprimir\/viajes\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId('trip-report')).toBeVisible();
  await expect(page.getByTestId('report-itinerary')).toContainText('Madrid');
  await expect(page.getByTestId('report-itinerary')).toContainText('Valencia');
  await expect(page.getByTestId('report-map').locator('img')).toBeVisible();
  await expect(page.getByTestId('report-print-button')).toBeVisible();

  expect(errors).toEqual([]);
});

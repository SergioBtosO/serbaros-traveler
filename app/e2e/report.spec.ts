import { expect, test, type Download, type Page } from '@playwright/test';
import { clickAddMember, submitMemberModal, submitTripModal } from './trip-modal';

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
 * - abre la vista de impresión PDF (`imprimir/viajes/:tripId`) y comprueba el CSS de impresión
 * - sin PII de los integrantes (D-07) y sin errores de consola ni violaciones CSP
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

const decode = async (download: Download) =>
  new TextDecoder('utf-8', { ignoreBOM: true }).decode(await readDownloadBytes(download));

/** Dato personal sintético del integrante: no puede salir en ningún formato (D-07, ADR-007). */
const PRIVATE_CITY = 'Ciudadsecreta';

test('TV1-037: exportar Word, HTML, PNG y abrir PDF usando la ruta de agenda (D-49)', async ({
  page,
  isMobile,
}) => {
  // Errores de página y de consola: las violaciones de CSP salen como errores de consola.
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });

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

  // D-49: una segunda ruta vacía pasa a ser la de edición; la de agenda sigue siendo la 1.ª.
  // Selector de rutas (móvil y escritorio): las rutas se ven al abrir el desplegable.
  const routePicker = page.getByTestId('route-picker');
  const tabs = page.getByRole('listbox', { name: 'Rutas del viaje' }).getByRole('option');
  const openRoutes = async () => {
    if ((await routePicker.getAttribute('aria-expanded')) !== 'true') await routePicker.click();
  };
  const closeRoutes = () => page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Añadir ruta' }).click();
  await page.getByRole('menuitem', { name: 'Nueva ruta vacía' }).click();
  await openRoutes();
  await expect(tabs).toHaveCount(2);
  await expect(page.getByTestId('stop-list').locator('li')).toHaveCount(0);
  await expect(tabs.first()).toContainText('Ruta de agenda');
  await closeRoutes();

  // Integrante con un dato personal (ciudad): el informe solo lleva nombre, rol y estado.
  const sections = page.getByRole('navigation', { name: 'Secciones del Planificador' });
  await sections.getByRole('link', { name: 'Integrantes' }).click();
  await clickAddMember(page);
  const form = page.getByRole('dialog').filter({ hasText: 'Añadir integrante' });
  await form.getByLabel('Nombre (obligatorio)').fill('Ana Informe');
  await form.getByText('Datos opcionales').click();
  await form.getByLabel('Ciudad (opcional)').fill(PRIVATE_CITY);
  await submitMemberModal(form);
  await expect(page.getByTestId('members-status')).toHaveText('Ana Informe añadido al viaje');

  const exportTrigger = page
    .getByTestId('workspace-trip-header')
    .getByTestId(isMobile ? 'mobile-trip-actions-trigger' : 'trip-export-trigger');

  // 1. Word (.doc HTML con BOM)
  await exportTrigger.click();
  const docDl = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Word/ }).click();
  const docFile = await docDl;
  expect(docFile.suggestedFilename()).toMatch(/^serbaros-traveler-informe-\d{4}-\d{2}-\d{2}\.doc$/);
  const docContent = await decode(docFile);
  expect(docContent.charCodeAt(0)).toBe(0xfeff);
  expect(docContent).toContain('Informe &lt;Seguro&gt; 2027');
  expect(docContent).not.toContain('<Seguro>');
  expect(docContent).toContain('Madrid');
  expect(docContent).toContain('Valencia');
  expect(docContent).toContain('Ana Informe');
  expect(docContent).not.toContain(PRIVATE_CITY);
  expect(docContent).not.toContain('<script');

  // 2. HTML: mismo contenido, sin BOM
  await exportTrigger.click();
  const htmlDl = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Página web/ }).click();
  const htmlFile = await htmlDl;
  expect(htmlFile.suggestedFilename()).toMatch(
    /^serbaros-traveler-informe-\d{4}-\d{2}-\d{2}\.html$/,
  );
  const htmlContent = await decode(htmlFile);
  expect(htmlContent.charCodeAt(0)).not.toBe(0xfeff);
  expect(htmlContent).toContain('<!DOCTYPE html>');
  expect(htmlContent).toContain('Informe &lt;Seguro&gt; 2027');
  expect(htmlContent).toContain('Valencia');
  expect(htmlContent).not.toContain(PRIVATE_CITY);
  // El nombre lleva la fecha local del navegador, no la UTC.
  const localDate = await page.evaluate(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });
  expect(htmlFile.suggestedFilename()).toBe(`serbaros-traveler-informe-${localDate}.html`);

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
  const report = page.getByTestId('trip-report');
  await expect(report).toBeVisible();
  await expect(page.getByTestId('report-itinerary')).toContainText('Madrid');
  await expect(page.getByTestId('report-itinerary')).toContainText('Valencia');
  await expect(page.getByTestId('report-members')).toContainText('Ana Informe');
  await expect(report).not.toContainText(PRIVATE_CITY);
  await expect(page.getByTestId('report-map').locator('img')).toBeVisible();
  await expect(page.getByTestId('report-print-button')).toBeVisible();

  // CSS de impresión: solo queda el informe (sin acciones ni shell) y la cabecera se repite.
  await page.emulateMedia({ media: 'print' });
  await expect(report).toBeVisible();
  await expect(page.getByTestId('report-print-button')).toBeHidden();
  await expect(page.getByRole('banner')).toBeHidden();
  expect(
    await page
      .getByTestId('report-itinerary')
      .locator('thead')
      .evaluate((el) => getComputedStyle(el).display),
  ).toBe('table-header-group');
  await page.emulateMedia({ media: 'screen' });

  expect(errors).toEqual([]);
});

test('P04: Dashboard · Finanzas con estimación del grupo, gasto real y moneda (D-50)', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });

  await startAs(page, 'Viajera Finanzas');
  await page.goto('/finanzas');
  await expect(page.getByText('Aún no hay presupuestos')).toBeVisible();

  await newTrip(page, 'Finanzas 2027');
  await page.getByLabel('Buscar ciudad').fill('madr');
  await page
    .getByTestId('city-results')
    .getByRole('button', { name: /Madrid/ })
    .first()
    .click();
  await expect(page.getByTestId('planner-status')).toContainText('Madrid añadida');

  await page.goto('/finanzas');
  const row = page.getByTestId('finances-table').getByRole('row', { name: /Finanzas 2027/ });
  await expect(row).toBeVisible();
  // Forma compacta de D-50: «… €» sin decimales; sin gasto real todavía.
  await expect(row).toContainText(/\d+\u00a0€/);
  await expect(page.getByTestId('finances-kpis')).toContainText('Gasto real');

  await page.getByTestId('finances-currency').selectOption('USD');
  await expect(row).toContainText('US$');

  await row.getByRole('button', { name: 'Presupuesto de Finanzas 2027' }).click();
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador\/presupuesto$/);

  expect(errors).toEqual([]);
});

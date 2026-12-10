import { expect, test, type Page } from '@playwright/test';
import { submitTripModal } from './trip-modal';

/**
 * E2E del respaldo v6 (adenda S05 de ADR-005, D-46): lo creado en V1 en la Agenda sale en el archivo
 * **una sola vez**, y al importarlo como copia aparece en el viaje copiado sin duplicarse. Datos
 * sintéticos, sin PII; la búsqueda usa la lista local de ciudades (sin tráfico a Nominatim).
 */

interface BackupFile {
  readonly version: number;
  readonly trips: readonly {
    readonly id: string;
    readonly tripMeta: { readonly title: string };
    readonly agenda: { readonly entries: readonly unknown[] };
    readonly v1?: {
      readonly agenda: {
        readonly entries: readonly { readonly data: Record<string, unknown> }[];
        readonly experiences: readonly { readonly data: Record<string, unknown> }[];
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

async function tripWithRoute(page: Page): Promise<string> {
  await page.goto('/viajes');
  await page
    .getByRole('button', { name: 'Nuevo viaje', exact: true })
    .filter({ visible: true })
    .first()
    .click();
  const modal = page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });
  await modal.getByLabel('Título del viaje').fill('Respaldo de prueba');
  await submitTripModal(modal, 'Iniciar viaje');
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
  const status = page.getByTestId('planner-status');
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
  return page.url().replace(/\/planificador$/, '/agenda');
}

async function addRatedEntry(page: Page, agendaUrl: string) {
  await page.goto(agendaUrl);
  await page
    .getByTestId('agenda-add-entry')
    .or(page.getByRole('button', { name: 'Actividad', exact: true }))
    .filter({ visible: true })
    .first()
    .click();
  const entryDialog = page.getByRole('dialog', { name: 'Nueva actividad del día' });
  await entryDialog.getByLabel('Título').fill('Museo del Prado');
  await entryDialog.getByLabel('Lugar').fill('Madrid');
  await entryDialog.getByRole('button', { name: 'Guardar actividad' }).click();
  await expect(entryDialog).toBeHidden();
  await page.getByRole('button', { name: 'Calificar Museo del Prado' }).click();
  const rateDialog = page.getByRole('dialog', { name: /Calificar: Museo del Prado/ });
  await rateDialog.getByTestId('experience-rating-4').check();
  await rateDialog.getByRole('button', { name: 'Guardar calificación' }).click();
  await expect(rateDialog).toBeHidden();
  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('agenda-rating')).toContainText('4 ★');
}

/**
 * Descarga el respaldo y lo lee en el navegador (los E2E no tienen tipos de Node para `fs`).
 */
async function downloadBackup(page: Page): Promise<{ path: string; file: BackupFile }> {
  await page.goto('/respaldo');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar respaldo JSON' }).click();
  const path = (await (await download).path())!;
  // Un <input type=file> propio del test: la app vacía el suyo en cuanto lee el archivo.
  await page.evaluate(() => {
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

const entryTitles = (trip: BackupFile['trips'][number]) =>
  (trip.v1?.agenda?.entries ?? []).map((e) => e.data['title']);

test('respaldo v6: la agenda de V1 sale una vez y se importa como copia sin duplicarse', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startAs(page, 'Viajera Respaldo');
  const agendaUrl = await tripWithRoute(page);
  await addRatedEntry(page, agendaUrl);

  // D-46: con «incluir adjuntos» se avisa del tamaño; se exporta con las opciones por defecto.
  await page.goto('/respaldo');
  const attachments = page.getByLabel('Incluir portadas, fotos y recibos');
  await attachments.check();
  await expect(page.getByTestId('attachments-size-note')).toContainText('muchos megas');
  await attachments.uncheck();
  await expect(page.getByTestId('attachments-size-note')).toBeHidden();

  const first = await downloadBackup(page);
  expect(first.file.version).toBe(6);
  expect(first.file.trips).toHaveLength(1);
  const [original] = first.file.trips;
  expect(entryTitles(original!)).toEqual(['Museo del Prado']);
  expect(original!.agenda.entries).toEqual([]);
  expect(original!.v1!.agenda!.experiences.map((e) => e.data['rating'])).toEqual([4]);

  // Importar como copia: la copia trae su entrada y su calificación, una sola vez.
  await page.getByLabel('Archivo JSON (máximo 50 MB)').setInputFiles(first.path);
  await expect(page.getByTestId('import-preview')).toBeVisible();
  await page.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect(page.getByText(/Importación completada/)).toBeVisible();

  const second = await downloadBackup(page);
  expect(second.file.trips).toHaveLength(2);
  for (const trip of second.file.trips) expect(entryTitles(trip)).toEqual(['Museo del Prado']);
  const copy = second.file.trips.find((t) => t.id !== original!.id)!;

  // Abrir la Agenda de la copia no vuelve a consumir nada ni duplica.
  await page.goto(`/viajes/${copy.id}/agenda`);
  await expect(page.getByTestId('agenda-title')).toHaveText('Agenda');
  await expect(page.getByTestId('agenda-day-items').getByText('Museo del Prado')).toHaveCount(1);
  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.getByTestId('agenda-rating')).toContainText('4 ★');
  const third = await downloadBackup(page);
  for (const trip of third.file.trips) expect(entryTitles(trip)).toEqual(['Museo del Prado']);
  expect(errors).toEqual([]);
});

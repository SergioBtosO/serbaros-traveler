import { expect, test, type Page } from '@playwright/test';

/**
 * E2E de M2 (deuda de S05): la portada de V1 entra en el respaldo v6 solo con «Incluir portadas, fotos
 * y recibos» (D-46) y vuelve a `FileStorage` al importar. Datos sintéticos, sin PII.
 */

interface BackupFile {
  readonly trips: readonly {
    readonly id: string;
    readonly v1?: {
      readonly cover?: { readonly mimeType: string } | null;
      readonly coverData?: string;
    };
  }[];
}

async function startAs(page: Page, name: string) {
  await page.goto('/');
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill(name);
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
}

const modal = (page: Page) =>
  page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });

/** Elige en el modal una portada PNG real de 800×500 (degradado). */
async function chooseCover(page: Page) {
  await expect(page.locator('#trip-cover-file')).toBeAttached();
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 500;
    const context = canvas.getContext('2d')!;
    const gradient = context.createLinearGradient(0, 0, 800, 500);
    gradient.addColorStop(0, '#0ea5e9');
    gradient.addColorStop(1, '#f97316');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 800, 500);
    const blob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), 'image/png'),
    );
    const input = document.querySelector<HTMLInputElement>('#trip-cover-file')!;
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], 'portada.png', { type: 'image/png' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

/** `tripId` de cada registro de la tabla `files`, leído directamente de IndexedDB. */
async function fileTrips(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const request = indexedDB.open('serbaros-traveler');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const all = db.transaction('files').objectStore('files').getAll();
          all.onsuccess = () => {
            resolve((all.result as { tripId: string }[]).map((r) => r.tripId).sort());
            db.close();
          };
          all.onerror = () => reject(all.error);
        };
      }),
  );
}

/** Descarga el respaldo con las casillas indicadas y lo lee en el navegador. */
async function downloadBackup(
  page: Page,
  attachments: boolean,
): Promise<{ path: string; file: BackupFile }> {
  await page.goto('/respaldo');
  const box = page.getByLabel('Incluir portadas, fotos y recibos');
  if (attachments) await box.check();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar respaldo JSON' }).click();
  const path = (await (await download).path())!;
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

test('M2: la portada va en el respaldo con «incluir adjuntos» y la copia importada la conserva', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startAs(page, 'Viajera Portada');

  await page.goto('/viajes');
  await page
    .getByRole('button', { name: 'Nuevo viaje', exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await modal(page).getByLabel('Título del viaje').fill('Portada al respaldo');
  await chooseCover(page);
  await expect(modal(page).getByTestId('trip-cover-preview')).toBeVisible();
  await expect(modal(page).locator('#trip-cover-hint')).toContainText(
    'Va en el respaldo si marcas «Incluir portadas, fotos y recibos»',
  );
  await modal(page).getByRole('button', { name: 'Iniciar viaje' }).click();
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
  const originalId = /\/viajes\/([0-9a-f-]{36})\//.exec(page.url())![1]!;

  // Sin la casilla no va (D-27); con ella, incrustada como JPEG (D-46).
  const plain = await downloadBackup(page, false);
  expect(plain.file.trips[0]!.v1?.cover ?? null).toBeNull();
  expect(plain.file.trips[0]!.v1?.coverData).toBeUndefined();
  const full = await downloadBackup(page, true);
  expect(full.file.trips[0]!.v1?.cover?.mimeType).toBe('image/jpeg');
  expect(full.file.trips[0]!.v1?.coverData).toMatch(/^data:image\/jpeg;base64,/);

  // Importar como copia: la copia tiene su propio binario en IndexedDB y lo enseña en su cabecera.
  await page.getByLabel('Archivo JSON (máximo 50 MB)').setInputFiles(full.path);
  await expect(page.getByTestId('import-preview')).toBeVisible();
  await page.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect(page.getByText(/Importación completada/)).toBeVisible();
  const owners = await fileTrips(page);
  expect(owners).toHaveLength(2);
  const copyId = owners.find((id) => id !== originalId)!;
  expect(copyId).toBeTruthy();

  await page.goto(`/viajes/${copyId}/planificador`);
  const banner = page.getByTestId('workspace-trip-header');
  await expect(banner).toHaveAttribute('data-has-cover', 'true');
  await expect(banner.getByTestId('blob-image')).toHaveAttribute('src', /^blob:/);
  expect(errors).toEqual([]);
});

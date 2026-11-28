import { expect, test, type Page } from '@playwright/test';

/**
 * E2E de adjuntos (TV1-034): portada del viaje con `IndexedDbFileStorage`, `CanvasImageCompressor`
 * (canvas real del navegador, que jsdom no tiene) y el lightbox. Corre con la CSP de ADR-016, así que
 * también comprueba que `img-src blob:` basta. Las imágenes se generan en el navegador: sin fotos reales.
 */

/** Errores de consola y violaciones de CSP. */
async function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`CSP: ${e.violatedDirective} bloqueó ${e.blockedURI || '(inline)'}`);
    });
  });
  return problems;
}

async function startAs(page: Page, name: string) {
  await page.goto('/');
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill(name);
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
}

const modal = (page: Page) =>
  page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });

/** PNG real de `width`×`height` dibujado en un canvas de la página (degradado, para que pese). */
async function syntheticPng(page: Page, width: number, height: number): Promise<Buffer> {
  const base64 = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const context = canvas.getContext('2d')!;
      const gradient = context.createLinearGradient(0, 0, w, h);
      gradient.addColorStop(0, '#0ea5e9');
      gradient.addColorStop(1, '#f97316');
      context.fillStyle = gradient;
      context.fillRect(0, 0, w, h);
      return canvas.toDataURL('image/png').split(',')[1]!;
    },
    [width, height] as const,
  );
  return Buffer.from(base64, 'base64');
}

/** Registros de la tabla `files` (sin el binario), leídos directamente de IndexedDB. */
async function storedFiles(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ mimeType: string; sizeBytes: number; isBlob: boolean }[]>((resolve, reject) => {
        const request = indexedDB.open('serbaros-traveler');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const all = db.transaction('files').objectStore('files').getAll();
          all.onsuccess = () => {
            resolve(
              (all.result as { mimeType: string; sizeBytes: number; blob: unknown }[]).map((r) => ({
                mimeType: r.mimeType,
                sizeBytes: r.sizeBytes,
                isBlob: r.blob instanceof Blob,
              })),
            );
            db.close();
          };
          all.onerror = () => reject(all.error);
        };
      }),
  );
}

async function openNewTrip(page: Page, title: string) {
  await page.goto('/viajes');
  await page.getByRole('main').getByRole('button', { name: 'Nuevo viaje', exact: true }).click();
  await expect(modal(page).getByRole('heading', { name: 'Define tu viaje' })).toBeVisible();
  await modal(page).getByLabel('Título del viaje').fill(title);
}

const coverInput = (page: Page) => modal(page).getByLabel(/Elegir una imagen|Cambiar la imagen/);

async function editTrip(page: Page, title: string) {
  await page.goto('/viajes');
  await page.getByRole('button', { name: `Editar viaje ${title}` }).click();
  await expect(modal(page).getByRole('heading', { name: 'Editar tu viaje' })).toBeVisible();
}

test('portada: se reduce a 1280×800, se guarda como Blob, se ve como blob: y se abre en el lightbox', async ({
  page,
}) => {
  const problems = await watch(page);
  await startAs(page, 'Viajera E2E');
  const png = await syntheticPng(page, 3000, 2000);

  await openNewTrip(page, 'Islandia');
  await coverInput(page).setInputFiles({ name: 'portada.png', mimeType: 'image/png', buffer: png });
  const preview = modal(page).getByRole('img', { name: 'Portada del viaje' });
  await expect(preview).toBeVisible();
  await expect(preview).toHaveAttribute('src', /^blob:http:\/\/127\.0\.0\.1:\d+\//);
  await modal(page).getByRole('button', { name: 'Iniciar viaje' }).click();
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);

  // Un solo registro, JPEG y Blob de verdad (no dataURL), más ligero que el PNG original.
  const files = await storedFiles(page);
  expect(files).toHaveLength(1);
  expect(files[0]).toMatchObject({ mimeType: 'image/jpeg', isBlob: true });
  expect(files[0]!.sizeBytes).toBeLessThan(png.length);

  // Tras recargar sigue ahí, con el tamaño del formato legacy (3000×2000 → 1200×800).
  await page.reload();
  await editTrip(page, 'Islandia');
  const saved = modal(page).getByRole('img', { name: 'Portada del viaje' });
  await expect(saved).toBeVisible();
  const size = await saved.evaluate((img: HTMLImageElement) => [
    img.naturalWidth,
    img.naturalHeight,
  ]);
  expect(size).toEqual([1200, 800]);

  // Lightbox: se abre con el teclado, tiene alt, Esc lo cierra y el foco vuelve a la miniatura.
  const open = modal(page).getByTestId('trip-cover-preview');
  await open.focus();
  await page.keyboard.press('Enter');
  const viewer = page.getByRole('dialog', { name: 'Portada del viaje' });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByTestId('lightbox-image')).toHaveAttribute('alt', 'Portada del viaje');
  await expect(viewer.getByTestId('lightbox-image')).toHaveAttribute('src', /^blob:/);
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(modal(page)).toBeVisible();
  await expect(open).toBeFocused();

  // Quitar la portada borra el binario.
  await modal(page).getByTestId('trip-cover-remove').click();
  await expect(modal(page).getByRole('img', { name: 'Portada del viaje' })).toHaveCount(0);
  await modal(page).getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(modal(page)).toHaveCount(0);
  expect(await storedFiles(page)).toEqual([]);

  expect(problems).toEqual([]);
});

test('portada: rechaza lo que no es imagen o no se puede leer, sin guardar nada', async ({
  page,
}) => {
  const problems = await watch(page);
  await startAs(page, 'Viajera E2E');
  await openNewTrip(page, 'Noruega');

  // Un texto con extensión .jpg: los magic bytes lo delatan.
  await coverInput(page).setInputFiles({
    name: 'falsa.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('esto no es una imagen'),
  });
  await expect(modal(page).getByTestId('trip-cover-error')).toHaveText(
    'La portada tiene que ser una imagen JPEG, PNG o WebP.',
  );

  // Cabecera PNG válida y el resto basura: el navegador no la decodifica.
  const broken = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(200, 7),
  ]);
  await coverInput(page).setInputFiles({ name: 'rota.png', mimeType: 'image/png', buffer: broken });
  await expect(modal(page).getByTestId('trip-cover-error')).toHaveText(
    'No se pudo leer la imagen. Prueba con otra foto.',
  );
  await expect(modal(page).getByRole('img', { name: 'Portada del viaje' })).toHaveCount(0);

  // El viaje se crea igual, sin portada.
  await modal(page).getByRole('button', { name: 'Iniciar viaje' }).click();
  await expect(page).toHaveURL(/\/planificador$/);
  expect(await storedFiles(page)).toEqual([]);
  expect(problems).toEqual([]);
});

test('portada: sin cuota avisa (D1c-1), no borra nada y el viaje queda creado para reintentar', async ({
  page,
}) => {
  const problems = await watch(page);
  // El navegador dice que queda 1 kB libre.
  await page.addInitScript(() => {
    Object.defineProperty(navigator.storage, 'estimate', {
      value: async () => ({ usage: 50_000_000, quota: 50_001_000 }),
    });
  });
  await startAs(page, 'Viajera E2E');
  const png = await syntheticPng(page, 800, 500);
  await openNewTrip(page, 'Finlandia');
  await coverInput(page).setInputFiles({ name: 'portada.png', mimeType: 'image/png', buffer: png });
  await expect(modal(page).getByRole('img', { name: 'Portada del viaje' })).toBeVisible();
  await modal(page).getByRole('button', { name: 'Iniciar viaje' }).click();

  const error = modal(page).getByTestId('trip-cover-error');
  await expect(error).toContainText('El viaje se ha creado, pero no su portada.');
  await expect(error).toContainText('No se ha borrado nada');
  expect(await storedFiles(page)).toEqual([]);

  // Cancelar deja un solo viaje, sin portada: no se crea dos veces ni queda nada a medias.
  await modal(page).getByRole('button', { name: 'Cancelar' }).click();
  await page.goto('/viajes');
  await expect(page.locator('article[data-trip-id]')).toHaveCount(1);
  expect(problems).toEqual([]);
});

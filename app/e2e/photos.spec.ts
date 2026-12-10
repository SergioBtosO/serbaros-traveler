import { expect, test, type Page } from '@playwright/test';
import { advanceTripModalOnMobile, submitTripModal } from './trip-modal';

/**
 * E2E de adjuntos (TV1-034): portada del viaje con `IndexedDbFileStorage`, `CanvasImageCompressor`
 * (canvas real del navegador, que jsdom no tiene) y el lightbox. Corre con la CSP de ADR-016, así que
 * también comprueba que `img-src blob:` basta. Los archivos se crean en la propia página (sin fotos
 * reales ni `Buffer`, que el typecheck de e2e no tiene) y se ponen en el input con `DataTransfer`.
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
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
}

const modal = (page: Page) =>
  page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });

type Sample =
  /** PNG real de `width`×`height`: mitad izquierda transparente y degradado a la derecha. */
  | { readonly kind: 'png'; readonly width: number; readonly height: number }
  /** Texto con nombre `.jpg` y MIME `image/jpeg`. */
  | { readonly kind: 'text' }
  /** Cabecera PNG válida (100×100) y el resto basura. */
  | { readonly kind: 'broken' };

/**
 * Elige un archivo en un campo de archivo (por defecto, el de portada del modal abierto). Devuelve su
 * tamaño en bytes.
 */
async function chooseCover(
  page: Page,
  sample: Sample,
  selector = '#trip-cover-file',
): Promise<number> {
  await expect(page.locator(selector)).toBeAttached();
  return page.evaluate(
    async ([s, sel]) => {
      let file: File;
      if (s.kind === 'png') {
        const canvas = document.createElement('canvas');
        canvas.width = s.width;
        canvas.height = s.height;
        const context = canvas.getContext('2d')!;
        const gradient = context.createLinearGradient(0, 0, s.width, s.height);
        gradient.addColorStop(0, '#0ea5e9');
        gradient.addColorStop(1, '#f97316');
        context.fillStyle = gradient;
        context.fillRect(s.width / 2, 0, s.width / 2, s.height);
        const blob = await new Promise<Blob>((resolve) =>
          canvas.toBlob((b) => resolve(b!), 'image/png'),
        );
        file = new File([blob], 'portada.png', { type: 'image/png' });
      } else if (s.kind === 'text') {
        file = new File(['esto no es una imagen'], 'falsa.jpg', { type: 'image/jpeg' });
      } else {
        const bytes = new Uint8Array(208).fill(7);
        // Firma e IHDR de 100×100 válidos (pasa el tope de píxeles); los datos, basura.
        bytes.set([
          0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52,
        ]);
        bytes.set([0, 0, 0, 100, 0, 0, 0, 100], 16);
        file = new File([bytes], 'rota.png', { type: 'image/png' });
      }
      const input = document.querySelector<HTMLInputElement>(sel)!;
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return file.size;
    },
    [sample, selector] as const,
  );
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
  await page
    .getByRole('button', { name: 'Nuevo viaje', exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await expect(modal(page).getByRole('heading', { name: 'Define tu viaje' })).toBeVisible();
  await modal(page).getByLabel('Título del viaje').fill(title);
  await advanceTripModalOnMobile(modal(page));
}

async function editTrip(page: Page, title: string) {
  await page.goto('/viajes');
  await page.getByRole('button', { name: `Acciones del viaje ${title}`, exact: true }).click();
  await page.getByRole('menuitem', { name: `Editar viaje ${title}` }).click();
  await expect(modal(page).getByRole('heading', { name: 'Editar tu viaje' })).toBeVisible();
  await advanceTripModalOnMobile(modal(page));
}

test('portada: se reduce a 1280×800, se guarda como Blob, se ve como blob: y se abre en el lightbox', async ({
  page,
}) => {
  const problems = await watch(page);
  await startAs(page, 'Viajera E2E');

  await openNewTrip(page, 'Islandia');
  const originalBytes = await chooseCover(page, { kind: 'png', width: 3000, height: 2000 });
  const preview = modal(page).getByRole('img', { name: 'Portada del viaje Islandia' });
  await expect(preview).toBeVisible();
  await expect(preview).toHaveAttribute('src', /^blob:http:\/\/127\.0\.0\.1:\d+\//);
  await modal(page).getByRole('button', { name: 'Iniciar viaje' }).click();
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);

  // Un solo registro, JPEG y Blob de verdad (no dataURL), más ligero que el PNG original.
  const files = await storedFiles(page);
  expect(files).toHaveLength(1);
  expect(files[0]).toMatchObject({ mimeType: 'image/jpeg', isBlob: true });
  expect(files[0]!.sizeBytes).toBeLessThan(originalBytes);

  // Tras recargar sigue ahí, con el tamaño del formato legacy (3000×2000 → 1200×800) y la parte
  // transparente del PNG en blanco, no en negro.
  await page.reload();
  await editTrip(page, 'Islandia');
  const saved = modal(page).getByRole('img', { name: 'Portada del viaje Islandia' });
  await expect(saved).toBeVisible();
  const pixels = await saved.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const context = canvas.getContext('2d')!;
    context.drawImage(img, 0, 0);
    return {
      size: [img.naturalWidth, img.naturalHeight],
      corner: [...context.getImageData(10, 10, 1, 1).data],
    };
  });
  expect(pixels.size).toEqual([1200, 800]);
  for (const channel of pixels.corner.slice(0, 3)) expect(channel).toBeGreaterThan(245);

  // Lightbox: se abre con el teclado, tiene alt, Esc lo cierra y el foco vuelve a la miniatura.
  const open = modal(page).getByTestId('trip-cover-preview');
  await open.focus();
  await page.keyboard.press('Enter');
  const viewer = page.getByRole('dialog', { name: 'Portada del viaje Islandia' });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByTestId('lightbox-image')).toHaveAttribute(
    'alt',
    'Portada del viaje Islandia',
  );
  await expect(viewer.getByTestId('lightbox-image')).toHaveAttribute('src', /^blob:/);
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(modal(page)).toBeVisible();
  await expect(open).toBeFocused();

  // Quitar la portada subida: vuelve a la portada por defecto.
  await modal(page).getByTestId('trip-cover-remove').click();
  await expect(modal(page).getByTestId('trip-cover-remove')).toHaveCount(0);
  await submitTripModal(modal(page), 'Guardar cambios');
  await expect(modal(page)).toHaveCount(0);

  expect(problems).toEqual([]);
});

test('portada: rechaza lo que no es imagen o no se puede leer, sin guardar nada', async ({
  page,
}) => {
  const problems = await watch(page);
  await startAs(page, 'Viajera E2E');
  await openNewTrip(page, 'Noruega');
  const input = page.locator('#trip-cover-file');

  // Un texto con extensión .jpg: los magic bytes lo delatan. El error queda asociado al campo.
  await chooseCover(page, { kind: 'text' });
  await expect(modal(page).getByTestId('trip-cover-error')).toHaveText(
    'La portada tiene que ser una imagen JPEG, PNG o WebP.',
  );
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(input).toHaveAttribute('aria-describedby', 'trip-cover-error');

  // Cabecera PNG válida y el resto basura: el navegador no la decodifica (y sin aviso de CSP).
  await chooseCover(page, { kind: 'broken' });
  await expect(modal(page).getByTestId('trip-cover-error')).toHaveText(
    'No se pudo leer la imagen. Prueba con otra foto.',
  );
  await expect(modal(page).getByTestId('trip-cover-remove')).toHaveCount(0);

  // El viaje se crea igual, sin portada personalizada.
  await submitTripModal(modal(page), 'Iniciar viaje');
  await expect(page).toHaveURL(/\/planificador$/);
  expect(await storedFiles(page)).toHaveLength(1);
  expect(problems).toEqual([]);
});

test('portada: sin cuota avisa (D1c-1), no borra nada y el viaje queda creado una sola vez', async ({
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
  await openNewTrip(page, 'Finlandia');
  await chooseCover(page, { kind: 'png', width: 800, height: 500 });
  await expect(modal(page).getByRole('img', { name: /Portada del viaje/ })).toBeVisible();
  await submitTripModal(modal(page), 'Iniciar viaje');

  const error = modal(page).getByTestId('trip-cover-error');
  await expect(error).toContainText('El viaje se ha creado, pero no su portada.');
  await expect(error).toContainText('No se ha borrado nada');
  expect(await storedFiles(page)).toEqual([]);

  // Cerrar deja un solo viaje, sin portada: no se crea dos veces ni queda nada a medias.
  await page.keyboard.press('Escape');
  await page.goto('/viajes');
  await expect(page.locator('[data-trip-id]')).toHaveCount(1);
  expect(problems).toEqual([]);
});

test('portada: el duplicado tiene su propia copia y la conserva al borrar el original', async ({
  page,
}) => {
  const problems = await watch(page);
  await startAs(page, 'Viajera E2E');
  await openNewTrip(page, 'Escocia');
  await chooseCover(page, { kind: 'png', width: 1600, height: 1000 });
  await expect(modal(page).getByRole('img', { name: /Portada del viaje/ })).toBeVisible();
  await submitTripModal(modal(page), 'Iniciar viaje');
  await expect(page).toHaveURL(/\/planificador$/);

  await page.goto('/viajes');
  await page.getByRole('button', { name: 'Acciones del viaje Escocia', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Duplicar viaje Escocia' }).click();
  await expect(page.getByTestId('trips-notice')).toHaveText('Viaje duplicado');
  expect(await storedFiles(page)).toHaveLength(2);

  await page.getByRole('button', { name: 'Acciones del viaje Escocia', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Eliminar viaje Escocia', exact: true }).click();
  await page.getByTestId('confirm-dialog-ok').click();
  await expect(page.getByTestId('trips-notice')).toHaveText('"Escocia" eliminado');
  expect(await storedFiles(page)).toHaveLength(1);

  await editTrip(page, 'Escocia (Copia)');
  await expect(
    modal(page).getByRole('img', { name: 'Portada del viaje Escocia (Copia)' }),
  ).toBeVisible();
  expect(problems).toEqual([]);
});

test('portada: se ve en la tarjeta de Mis viajes y en la cabecera del viaje, y se va al quitarla', async ({
  page,
}) => {
  const problems = await watch(page);
  await startAs(page, 'Viajera E2E');
  await openNewTrip(page, 'Noruega');
  await chooseCover(page, { kind: 'png', width: 1600, height: 1000 });
  await expect(modal(page).getByRole('img', { name: /Portada del viaje/ })).toBeVisible();
  await submitTripModal(modal(page), 'Iniciar viaje');
  await expect(page).toHaveURL(/\/planificador$/);

  // Encabezado contextual del viaje con portada integrada en todas las secciones del viaje.
  const banner = page.getByTestId('workspace-trip-header');
  await expect(banner).toHaveAttribute('data-has-cover', 'true');
  const bannerImage = banner.getByTestId('blob-image');
  await expect(bannerImage).toHaveAttribute('src', /^blob:/);
  await expect(bannerImage).toHaveAttribute('alt', '');
  expect(await bannerImage.evaluate((img: HTMLImageElement) => img.decode().then(() => true))).toBe(
    true,
  );
  await expect(banner.getByTestId('workspace-trip-title')).toHaveText('Noruega');
  await expect(banner.getByTestId('workspace-trip-meta')).toBeVisible();

  // Tarjeta de Mis viajes.
  await page.goto('/viajes');
  const card = page.locator('[data-trip-id]', { hasText: 'Noruega' });
  await expect(card.locator('[data-has-cover]')).toBeVisible();
  await expect(card.getByTestId('blob-image')).toHaveAttribute('src', /^blob:/);

  // Al quitar la foto subida, vuelve a la portada por defecto sin recargar.
  await editTrip(page, 'Noruega');
  await modal(page).getByTestId('trip-cover-remove').click();
  await expect(modal(page).getByTestId('trip-cover-remove')).toHaveCount(0);
  await submitTripModal(modal(page), 'Guardar cambios');
  await expect(modal(page)).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('CSP: un <img> con una URL blob: dañada falla sin violar connect-src (ADR-016)', async ({
  page,
}) => {
  const problems = await watch(page);
  await startAs(page, 'Viajera E2E');
  const outcome = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const bytes = new Uint8Array(64).fill(7);
        bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
        const img = new Image();
        img.onload = () => resolve('load');
        img.onerror = () => resolve('error');
        img.src = url;
        document.body.append(img);
      }),
  );
  expect(outcome).toBe('error');
  // Margen para que llegue un posible aviso de CSP tras el fallo de la imagen.
  await page.waitForTimeout(500);
  expect(problems).toEqual([]);
});

/** Viaje con Madrid (2 noches) y Valencia en la ruta; devuelve la URL de su Agenda. */
async function tripWithAgenda(page: Page, title: string): Promise<string> {
  await openNewTrip(page, title);
  await modal(page).getByRole('button', { name: 'Iniciar viaje' }).click();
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

const rateDialog = (page: Page) =>
  page.getByRole('dialog', { name: /Calificar: Alojamiento en Madrid/ });

test('agenda: la foto de la experiencia avisa si no es imagen, se guarda y se ve en el lightbox compartido (M3, m4)', async ({
  page,
}) => {
  const problems = await watch(page);
  await startAs(page, 'Viajera E2E');
  await page.goto(await tripWithAgenda(page, 'Fotos de agenda'));
  await expect(page.getByTestId('agenda-day-items')).toContainText('Alojamiento en Madrid');

  await page.getByRole('button', { name: 'Calificar Alojamiento en Madrid' }).first().click();
  await expect(rateDialog(page)).toBeVisible();

  // M3: los magic bytes delatan el texto con nombre .jpg; mensaje propio, nada guardado.
  const beforeInvalid = await storedFiles(page);
  await chooseCover(page, { kind: 'text' }, '#experience-photo');
  await expect(rateDialog(page).getByRole('alert')).toHaveText(
    'La foto tiene que ser una imagen JPEG, PNG o WebP.',
  );
  expect(await storedFiles(page)).toEqual(beforeInvalid);

  // Una imagen buena se reduce y se guarda como Blob JPEG.
  await chooseCover(page, { kind: 'png', width: 2000, height: 1500 }, '#experience-photo');
  await expect(rateDialog(page).getByRole('status')).toHaveText('Foto guardada.');
  const files = await storedFiles(page);
  expect(files).toHaveLength(beforeInvalid.length + 1);
  expect(files[files.length - 1]).toMatchObject({ mimeType: 'image/jpeg', isBlob: true });
  await rateDialog(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(rateDialog(page)).toHaveCount(0);

  // m4: el lightbox compartido se abre con el teclado, pinta un blob: con alt, Esc lo cierra,
  // el foco vuelve al botón y la URL queda revocada.
  const open = page.getByRole('button', { name: 'Ver foto de Alojamiento en Madrid' }).first();
  await open.focus();
  await page.keyboard.press('Enter');
  const viewer = page.getByRole('dialog', { name: 'Fotos de la agenda' });
  const image = viewer.getByTestId('lightbox-image');
  await expect(image).toHaveAttribute('alt', 'Foto: Alojamiento en Madrid');
  await expect(image).toHaveAttribute('src', /^blob:/);
  const src = (await image.getAttribute('src'))!;
  expect(await image.evaluate((img: HTMLImageElement) => img.decode().then(() => true))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(open).toBeFocused();
  expect(problems).toEqual([]);
  // La URL revocada ya no se puede leer (y el navegador lo anota en consola: va después de comprobar).
  const alive = await page.evaluate(
    (url) =>
      fetch(url).then(
        () => true,
        () => false,
      ),
    src,
  );
  expect(alive).toBe(false);
});

test('agenda: sin cuota la foto avisa (D1c-1) y conserva la foto que había (M3)', async ({
  page,
}) => {
  const problems = await watch(page);
  await startAs(page, 'Viajera E2E');
  await page.goto(await tripWithAgenda(page, 'Agenda sin sitio'));
  const initialFiles = await storedFiles(page);
  await page.getByRole('button', { name: 'Calificar Alojamiento en Madrid' }).first().click();
  await chooseCover(page, { kind: 'png', width: 800, height: 500 }, '#experience-photo');
  await expect(rateDialog(page).getByRole('status')).toHaveText('Foto guardada.');
  const before = await storedFiles(page);
  expect(before).toHaveLength(initialFiles.length + 1);

  // A partir de aquí el navegador dice que queda 1 kB libre.
  await page.addInitScript(() => {
    Object.defineProperty(navigator.storage, 'estimate', {
      value: async () => ({ usage: 50_000_000, quota: 50_001_000 }),
    });
  });
  await page.reload();
  await page.getByRole('button', { name: 'Calificar Alojamiento en Madrid' }).first().click();
  await chooseCover(page, { kind: 'png', width: 640, height: 400 }, '#experience-photo');
  const alert = rateDialog(page).getByRole('alert');
  await expect(alert).toContainText('No queda espacio en este navegador para la foto.');
  await expect(alert).toContainText('No se ha borrado nada');
  // La foto anterior sigue guardada y se puede ver.
  expect(await storedFiles(page)).toEqual(before);
  await expect(rateDialog(page).getByRole('button', { name: 'Ver foto' })).toBeVisible();
  expect(problems).toEqual([]);
});

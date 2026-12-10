import { expect, test, type Page } from '@playwright/test';
import { waitForSwPrecache } from './sw-precache';
import { submitTripModal } from './trip-modal';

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

test('TV1-038a: manifest PWA válido con iconos de marca y sin datos de usuario en Cache API', async ({
  page,
}) => {
  const problems = await watch(page);
  await page.goto('/bienvenida');

  const manifestLink = page.locator('link[rel="manifest"][href="manifest.webmanifest"]');
  await expect(manifestLink).toHaveCount(1);

  const manifestRes = await page.request.get('/manifest.webmanifest');
  expect(manifestRes.status()).toBe(200);
  expect(manifestRes.headers()['content-type']).toContain('application/manifest+json');

  const manifest = (await manifestRes.json()) as {
    name: string;
    short_name: string;
    display: string;
    start_url: string;
    scope: string;
    icons: { src: string; purpose?: string }[];
  };
  expect(manifest.name).toBe('Traveler by Serbaros');
  expect(manifest.short_name).toBe('Traveler');
  expect(manifest.display).toBe('standalone');
  expect(manifest.start_url).toBe('/');
  expect(manifest.scope).toBe('/');

  for (const icon of manifest.icons) {
    const res = await page.request.get(icon.src);
    expect(res.status(), `Icono ${icon.src} debe responder 200`).toBe(200);
  }
  expect(problems).toEqual([]);
});

test('TV1-038a: Service Worker controla la página y funciona offline tras primera carga', async ({
  page,
  context,
}) => {
  const problems = await watch(page);

  // 1. Primera carga online: onboarding + crear un viaje + visitar Planificador (atlas y D3).
  await page.goto('/');
  await expect(page).toHaveURL(/\/bienvenida$/);
  await waitForSwPrecache(page);
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill('Viajera PWA');
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();

  await page.goto('/viajes/nuevo');
  const modal = page.getByRole('dialog');
  await modal.getByLabel('Título del viaje').fill('Escapada Offline');
  await modal.getByLabel('Fecha de inicio').fill('2027-05-10');
  await modal.getByLabel('Fecha de regreso').fill('2027-05-14');
  await submitTripModal(modal, 'Iniciar viaje');
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
  await expect(page.getByTestId('workspace-trip-title')).toHaveText('Escapada Offline');

  await page
    .getByRole('navigation', { name: 'Secciones del Planificador' })
    .getByRole('link', { name: 'Mapa' })
    .click();
  await expect(page.getByTestId('world-map').locator('[data-country]')).toHaveCount(177, {
    timeout: 15000,
  });

  // 2. Esperar a que el Service Worker esté activo y recargar para que controle esta pestaña.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(page.getByTestId('workspace-trip-title')).toHaveText('Escapada Offline');

  const hasController = await page.evaluate(() => navigator.serviceWorker.controller !== null);
  expect(hasController).toBe(true);

  // Verificar que Cache API no contiene datos de usuario ni peticiones a Nominatim.
  const cachedUrls = await page.evaluate(async () => {
    const names = await caches.keys();
    const urls: string[] = [];
    for (const name of names) {
      const cache = await caches.open(name);
      const reqs = await cache.keys();
      urls.push(...reqs.map((r) => r.url));
    }
    return urls;
  });
  expect(cachedUrls.some((u) => u.includes('nominatim.openstreetmap.org'))).toBe(false);
  expect(cachedUrls.some((u) => u.includes('/config/features.json'))).toBe(false);

  // 3. Cortar red real en el contexto y recargar / navegar / abrir el viaje.
  await context.setOffline(true);

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();

  await page.goto('/viajes');
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
  const tripCard = page
    .locator('[data-trip-id]')
    .filter({ has: page.getByRole('heading', { name: 'Escapada Offline', exact: true }) });
  await expect(tripCard).toBeVisible();

  await tripCard
    .getByRole('button', { name: /Planificar/ })
    .or(tripCard.getByRole('link', { name: /Planificar/ }))
    .first()
    .click();
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
  await expect(page.getByTestId('workspace-trip-title')).toHaveText('Escapada Offline');

  await page
    .getByRole('navigation', { name: 'Secciones del Planificador' })
    .getByRole('link', { name: 'Mapa' })
    .click();
  await expect(page.getByTestId('world-map').locator('[data-country]')).toHaveCount(177);

  await context.setOffline(false);
  expect(problems).toEqual([]);
});

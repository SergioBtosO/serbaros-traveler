import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { sharedApi, signIn, TOKEN, TRIP } from './shared-trip';
import { waitForSwPrecache } from './sw-precache';

/** Español e inglés (TV2-028, ADR-028). El build de pruebas trae el interruptor apagado. */
const KEY = 'serbaros_traveler_language_v1';

const offer = (target: Page | BrowserContext, languagesEnabled = true) =>
  target.route('**/config/environment.json', (route) =>
    route.fulfill({ json: { environment: 'production', accountEnabled: false, languagesEnabled } }),
  );

async function enter(page: Page) {
  await page.getByPlaceholder('What’s your name?').first().fill('Ana');
  await page.getByRole('button', { name: 'Start planning' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'My trips' })).toBeAttached();
}

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const serious = violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  expect(serious.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
}

/** Nada se sale por la derecha. */
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('se elige inglés en la bienvenida, se recuerda y se vuelve al español en el perfil', async ({
  page,
}) => {
  await offer(page);
  await page.goto('/bienvenida');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await page.getByRole('button', { name: 'EN · English' }).click();

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page).toHaveTitle('Welcome · Traveler');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('One app to plan');
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await expectAccessible(page);

  await enter(page);
  await page.goto('/perfil');
  await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible();
  await expect(page).toHaveTitle('My profile · Traveler');
  // Fecha británica: «Traveller since 27 December 2026».
  await expect(page.getByText(/Traveller since \d{1,2} [A-Z][a-z]+ \d{4}/)).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Español' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('heading', { name: 'Apariencia' })).toBeVisible();
  // El nombre que escribió la persona no cambia.
  await expect(page.getByLabel('Nombre')).toHaveValue('Ana');
});

test('cambiar de idioma no pierde la invitación abierta, y se lee en inglés', async ({ page }) => {
  await sharedApi(page, { role: null }, true, true);
  await page.goto(`/invitacion#${TOKEN}`);
  await page.getByRole('button', { name: 'EN · English' }).click();
  await expect(
    page.getByRole('heading', { name: 'You have been invited to a trip' }),
  ).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Sign in or create an account' }).click();
  await expect(
    page.getByRole('heading', { name: 'Ana is inviting you to “Andalucía”' }),
  ).toBeVisible();
  await expect(page.getByText('Viewer', { exact: true })).toBeVisible();
  await expect(page.getByText(/The invitation expires on 1 January, \d{2}:\d{2}\./)).toBeVisible();
  await page.getByRole('button', { name: 'Accept and join' }).click();
  await expect(page.getByRole('heading', { name: 'You are now in the trip' })).toBeVisible();
});

test('el marco del viaje y el cierre de sesión están en inglés', async ({ page }) => {
  await sharedApi(page, { role: 'editor' }, true, true);
  await signIn(page);
  await page.evaluate((key) => localStorage.setItem(key, 'en'), KEY);
  await page.goto(`/viajes/${TRIP}/planificador`);
  await expect(page.getByTestId('workspace-trip-title')).toHaveText('Andalucía');
  await expect(page.getByRole('navigation', { name: 'Trip phases' }).first()).toContainText(
    'Bookings',
  );
  await expect(page.getByRole('navigation', { name: 'Planner sections' })).toContainText('Budget');
  await expect(
    page.getByText(/12 Apr 2027 – 16 Apr 2027 · 3 \/ \d+ members · EUR/).first(),
  ).toBeVisible();

  await page.goto('/perfil');
  await page.getByRole('button', { name: 'Sign out' }).last().click();
  await expect(page.getByRole('heading', { name: 'Sign out?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
});

for (const theme of ['obsidian', 'daylight'] as const)
  test(`las cabeceras con selector caben de 320 a 768 px (${theme})`, async ({ page }) => {
    await sharedApi(page, { role: null }, true, true);
    await page.addInitScript((t) => localStorage.setItem('serbaros_traveler_theme_v1', t), theme);
    for (const lang of ['es', 'en']) {
      await page.goto('/bienvenida');
      await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [KEY, lang]);
      for (const path of ['/bienvenida', '/invitacion'])
        for (const width of [320, 360, 768]) {
          await page.setViewportSize({ width, height: 800 });
          await page.goto(path);
          await expect(page.getByTestId('language')).toBeVisible();
          expect(await overflow(page), `${path} ${lang} ${width}`).toBeLessThanOrEqual(0);
        }
      await expectAccessible(page);
    }
  });

test('un navegador en inglés recibe la sugerencia una sola vez', async ({ page }) => {
  await offer(page);
  await page.goto('/bienvenida');
  const suggestion = page.getByTestId('language-suggestion');
  await expect(suggestion).toContainText('Traveler is also available in English.');
  await expectAccessible(page);
  await suggestion.getByRole('button', { name: 'Español' }).click();
  await expect(suggestion).toBeHidden();
  await page.reload();
  await expect(page.getByTestId('language')).toBeVisible();
  await expect(suggestion).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
});

test('con el interruptor apagado solo hay español, también para quien usaba inglés', async ({
  page,
}) => {
  await offer(page, false);
  await page.goto('/bienvenida');
  await expect(page.getByRole('button', { name: 'Comienza a planificar' }).first()).toBeVisible();
  await expect(page.getByTestId('language')).toHaveCount(0);

  await page.evaluate((key) => localStorage.setItem(key, 'en'), KEY);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBeNull();
});

test.describe('sin conexión', () => {
  test.use({ serviceWorkers: 'allow' });

  test('la app sigue en inglés y se puede volver al español', async ({ page, context }) => {
    // Con Service Worker, la petición sale de él: la ruta va en el contexto.
    await offer(context);
    await page.goto('/bienvenida');
    await waitForSwPrecache(page);
    await page.getByRole('button', { name: 'EN · English' }).click();
    await enter(page);

    await context.unroute('**/config/environment.json');
    await context.setOffline(true);
    await page.goto('/perfil');
    await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible();
    await page.getByRole('button', { name: 'Español' }).click();
    await expect(page.getByRole('heading', { name: 'Apariencia' })).toBeVisible();
    await context.setOffline(false);
  });
});

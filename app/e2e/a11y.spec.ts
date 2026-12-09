import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { submitTripModal } from './trip-modal';

async function startAs(page: Page, name: string, theme: 'obsidian' | 'daylight' = 'obsidian') {
  await page.addInitScript((t) => {
    localStorage.setItem('serbaros_traveler_theme_v1', t);
  }, theme);
  await page.goto('/');
  await expect(page).toHaveURL(/\/bienvenida$/, { timeout: 10_000 });
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill(name);
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
}

async function createTrip(page: Page, title: string): Promise<string> {
  await page.goto('/viajes/nuevo');
  const modal = page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });
  await modal.getByLabel('Título del viaje').fill(title);
  await submitTripModal(modal, 'Iniciar viaje');
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
  return page.url().replace(/\/planificador$/, '');
}

async function expectNoSeriousA11yViolations(page: Page, routeLabel: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  const seriousOrCritical = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(
    seriousOrCritical,
    `Violaciones a11y (critical/serious) en ${routeLabel}: ${JSON.stringify(
      seriousOrCritical.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        nodes: v.nodes.slice(0, 3).map((n) => n.target),
      })),
      null,
      2,
    )}`,
  ).toEqual([]);
}

for (const theme of ['obsidian', 'daylight'] as const) {
  test(`TV1-039b: WCAG 2.1 AA sin violaciones critical/serious en tema ${theme}`, async ({
    page,
  }) => {
    test.setTimeout(90_000);

    // 1. Bienvenida (sin perfil aún)
    await page.addInitScript((t) => {
      localStorage.setItem('serbaros_traveler_theme_v1', t);
    }, theme);
    await page.goto('/bienvenida');
    await expect(page.getByPlaceholder('¿Cómo te llamas?').first()).toBeVisible();
    await expectNoSeriousA11yViolations(page, `/bienvenida (${theme})`);

    // 2. Onboarding + Inicio + Mis viajes + Perfil + Notificaciones + Respaldo
    await page.getByPlaceholder('¿Cómo te llamas?').first().fill('Viajera A11y');
    await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
    await expectNoSeriousA11yViolations(page, `/ (${theme})`);

    const tripBase = await createTrip(page, 'Viaje Accesible');
    await expect(page.getByLabel('Buscar ciudad')).toBeVisible();
    await expectNoSeriousA11yViolations(page, `planificador (${theme})`);

    const routes: [string, string][] = [
      [`${tripBase}/planificador/mapa`, 'mapa'],
      [`${tripBase}/planificador/integrantes`, 'integrantes'],
      [`${tripBase}/planificador/presupuesto`, 'presupuesto'],
      [`${tripBase}/reservas`, 'reservas'],
      [`${tripBase}/agenda`, 'agenda'],
      [`${tripBase}/balance`, 'balance'],
      ['/viajes', 'viajes'],
      ['/respaldo', 'respaldo'],
      ['/perfil', 'perfil'],
      ['/notificaciones', 'notificaciones'],
    ];

    for (const [url, label] of routes) {
      await page.goto(url);
      await expect(page.locator('main')).toBeVisible();
      await expectNoSeriousA11yViolations(page, `${label} (${theme})`);
    }
  });
}

test('TV1-039b: navegación por teclado, enlace Saltar al contenido y foco en diálogos', async ({
  page,
  isMobile,
}) => {
  await startAs(page, 'Teclado E2E', 'obsidian');

  // 1. Skip link en escritorio lleva el foco al contenido principal
  if (!isMobile) {
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Saltar al contenido' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#contenido')).toBeFocused();
  }

  // 2. Abrir diálogo "Nuevo viaje" desde botón, comprobar foco dentro y cerrar con Escape
  await page.goto('/viajes');
  const newTripBtn = page.getByRole('button', { name: /Nuevo viaje/i }).first();
  await expect(newTripBtn).toBeVisible();
  await newTripBtn.focus();
  await page.keyboard.press('Enter');

  const dialog = page
    .getByRole('dialog')
    .filter({ hasText: 'Cuéntanos lo esencial para comenzar' });
  await expect(dialog).toBeVisible();
  const titleInput = dialog.getByLabel('Título del viaje');
  await expect(titleInput).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

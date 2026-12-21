import { expect, test, type Page } from '@playwright/test';
import { fillTripDates, submitTripModal } from './trip-modal';

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1280', width: 1280, height: 800 },
] as const;

async function startAndCreateTrip(page: Page): Promise<string> {
  await page.goto('/');
  await expect(page).toHaveURL(/\/bienvenida$/, { timeout: 10_000 });
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill('Viajera Responsive');
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();

  await page.goto('/viajes/nuevo');
  const modal = page.getByRole('dialog').filter({ hasText: 'Cuéntanos lo esencial para comenzar' });
  await modal.getByLabel('Título del viaje').fill('Ruta Responsive');
  await fillTripDates(modal, '2026-12-22', '2026-12-31');
  await submitTripModal(modal, 'Iniciar viaje');
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}\/planificador$/);
  const status = page.getByTestId('planner-status');
  for (const [query, name, nights] of [
    ['madr', 'Madrid', '5'],
    ['valen', 'Valencia', '0'],
    ['sevil', 'Sevilla', '4'],
  ]) {
    await page.getByLabel('Buscar ciudad').fill(query);
    await page
      .getByTestId('city-results')
      .getByRole('button', { name: new RegExp(name) })
      .first()
      .click();
    await expect(status).toContainText(`${name} añadida`);
    if (nights !== '0') {
      const nightsInput = page.getByLabel(`Noches en ${name}`);
      await nightsInput.fill(nights);
      await nightsInput.blur();
      await expect(status).toContainText(`${name}: ${nights} noches`);
    }
  }
  return page.url().replace(/\/planificador$/, '');
}

async function expectNoHorizontalOverflow(page: Page, contextLabel: string) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
    };
  });
  expect(
    overflow.scrollWidth,
    `Desborde horizontal en ${contextLabel}: scrollWidth=${overflow.scrollWidth} > clientWidth=${overflow.clientWidth}`,
  ).toBeLessThanOrEqual(overflow.clientWidth);
}

test('TV1-039b: sin desborde horizontal en 360px, 768px y 1280px en rutas principales', async ({
  page,
}) => {
  test.setTimeout(90_000);
  // Este spec gestiona explícitamente los 3 viewports requeridos: basta correrlo en un proyecto.
  test.skip(test.info().project.name !== 'escritorio', 'Cubre los 3 viewports explícitamente');

  await page.setViewportSize({ width: 1280, height: 800 });
  const tripBase = await startAndCreateTrip(page);

  const routes: [string, string][] = [
    ['/', 'inicio'],
    ['/viajes', 'viajes'],
    [`${tripBase}/planificador`, 'planificador'],
    [`${tripBase}/planificador/integrantes`, 'integrantes'],
    [`${tripBase}/planificador/presupuesto`, 'presupuesto'],
    [`${tripBase}/reservas`, 'reservas'],
    [`${tripBase}/agenda`, 'agenda'],
    [`${tripBase}/balance`, 'balance'],
    ['/respaldo', 'respaldo'],
    ['/perfil', 'perfil'],
  ];

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const [url, label] of routes) {
      await page.goto(url);
      await expect(page.locator('main')).toBeVisible();
      if (label === 'agenda') {
        const dayItems = page.locator('[data-testid="agenda-day-strip"] li');
        await dayItems.first().waitFor({ state: 'visible' });
        expect(await dayItems.count()).toBeGreaterThanOrEqual(9);
      }
      await expectNoHorizontalOverflow(page, `${label} @ ${vp.name}`);
    }
  }
});

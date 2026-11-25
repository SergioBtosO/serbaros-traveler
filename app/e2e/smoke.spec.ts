import { expect, test, type Page } from '@playwright/test';

/** Recoge violaciones de CSP y errores de consola para afirmar que no hay ninguno. */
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

test('el shell carga sin violaciones de CSP ni errores', async ({ page }) => {
  const problems = await watch(page);
  await page.goto('/');
  await expect(page).toHaveURL(/\/inicio$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
  await expect(page).toHaveTitle('Inicio · Traveler');
  // Fuentes autoalojadas cargadas.
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('16px "Inter Variable"'))).toBe(true);
  expect(problems).toEqual([]);
});

test('la navegación lleva a cada sección', async ({ page, isMobile }) => {
  const problems = await watch(page);
  await page.goto('/inicio');
  for (const label of ['Planner', 'Reservas', 'Agenda', 'Balance', 'Perfil']) {
    if (isMobile)
      await page.getByRole('button', { name: 'Mostrar u ocultar la navegación' }).click();
    await page
      .getByRole('navigation', { name: 'Navegación principal' })
      .getByRole('link', { name: label })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: label })).toBeVisible();
    await expect(page).toHaveTitle(`${label} · Traveler`);
  }
  expect(problems).toEqual([]);
});

test('el tema se aplica antes de Angular y persiste con la clave legacy', async ({ page }) => {
  const problems = await watch(page);
  await page.goto('/inicio');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'obsidian');
  await expect(html).toHaveClass(/dark/);

  await page.getByRole('button', { name: 'Cambiar a tema claro' }).click();
  await expect(html).toHaveAttribute('data-theme', 'daylight');
  expect(await page.evaluate(() => localStorage.getItem('serbaros_traveler_theme_v1'))).toBe(
    'daylight',
  );

  // theme-boot.js aplica el tema guardado sin esperar a Angular: se comprueba con el bundle bloqueado.
  await page.route(/main-.*\.js$/, (route) => route.abort());
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'daylight');
  await expect(html).not.toHaveClass(/dark/);
  await page.unroute(/main-.*\.js$/);

  expect(problems.filter((p) => !p.includes('net::ERR_FAILED'))).toEqual([]);
});

test('el sidebar no escribe cookies', async ({ page, context }) => {
  await page.goto('/inicio');
  await page.getByRole('button', { name: 'Mostrar u ocultar la navegación' }).click();
  expect(await context.cookies()).toEqual([]);
});

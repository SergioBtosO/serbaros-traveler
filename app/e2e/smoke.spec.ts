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

/** Empieza como Viajero desde la portada (J01) y espera al inicio. */
async function startAs(page: Page, name: string) {
  await page.goto('/');
  await expect(page).toHaveURL(/\/bienvenida$/);
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill(name);
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
}

/** Página principal: en escritorio el menú lateral y en móvil la barra inferior. */
function mainNav(page: Page, isMobile: boolean) {
  return page.getByRole('navigation', {
    name: isMobile ? 'Navegación inferior' : 'Menú principal',
  });
}

test('sin Viajero se muestra la portada, sin violaciones de CSP ni errores', async ({ page }) => {
  const problems = await watch(page);
  await page.goto('/viajes');
  await expect(page).toHaveURL(/\/bienvenida$/);
  await expect(page).toHaveTitle('Bienvenida · Traveler');
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Una app para planificar, reservar y repartir tu viaje en grupo',
    }),
  ).toBeVisible();
  // Marca (manual §7 y §9): logo compacto en la portada y favicon e icono de iPhone del paquete de marca.
  await expect(
    page.getByRole('link', { name: 'Traveler by Serbaros' }).locator('svg'),
  ).toBeVisible();
  for (const [rel, href] of [
    ['icon', 'favicon.ico'],
    ['icon', 'favicon.svg'],
    ['apple-touch-icon', 'apple-touch-icon.png'],
  ]) {
    const link = page.locator(`link[rel="${rel}"][href="${href}"]`);
    await expect(link).toHaveCount(1);
    expect((await page.request.get(href)).status()).toBe(200);
  }
  // Fuentes autoalojadas cargadas.
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('16px "Inter Variable"'))).toBe(true);
  expect(problems).toEqual([]);
});

test('onboarding: valida el nombre, crea el perfil y lo conserva al recargar (J01)', async ({
  page,
  isMobile,
}) => {
  const problems = await watch(page);
  await page.goto('/bienvenida');
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(page.getByRole('alert').first()).toHaveText('Escribe tu nombre para empezar.');

  await startAs(page, 'Viajera E2E');
  await expect(page.getByRole('heading', { level: 2, name: 'Hola, Viajera E2E' })).toBeVisible();
  await expect(page.getByTestId('welcome-notice')).toContainText(
    'Hola, Viajera E2E. Crea tu primer viaje cuando quieras.',
  );
  // En escritorio se ve el menú del Viajero y el logo completo; en móvil, la barra inferior y la campana.
  if (isMobile) {
    await expect(page.getByTestId('header-home-link').locator('svg')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Navegación inferior' })).toBeVisible();
    await expect(page.getByTestId('notification-bell')).toBeVisible();
  } else {
    await expect(page.getByRole('button', { name: 'Menú del Viajero' })).toBeVisible();
    await expect(
      page
        .getByRole('link', { name: 'Traveler, ir al inicio' })
        .locator('svg')
        .filter({ visible: true }),
    ).toHaveCount(1);
  }
  await expect(page.getByText('Empieza tu primer viaje')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
  await page.goto('/bienvenida');
  await expect(page).toHaveURL(/\/$/);
  expect(problems).toEqual([]);
});

test('la navegación lleva a cada sección, marca la activa y mueve el foco al título', async ({
  page,
  isMobile,
}) => {
  const problems = await watch(page);
  await startAs(page, 'Viajera E2E');
  const sections = isMobile
    ? [
        ['Finanzas', 'Finanzas'],
        ['Estadísticas', 'Estadísticas'],
        ['Perfil', 'Mi perfil'],
        ['Viajes', 'Mis viajes'],
      ]
    : [
        ['Finanzas', 'Finanzas'],
        ['Estadísticas', 'Estadísticas'],
        ['Viajes', 'Mis viajes'],
      ];
  for (const [link, heading] of sections) {
    await mainNav(page, isMobile).getByRole('link', { name: link, exact: true }).click();
    const title = page.getByRole('heading', { level: 1, name: heading });
    await expect(title).toBeAttached();
    await expect(title).toBeFocused();
    await expect(page).toHaveTitle(`${heading} · Traveler`);
    await expect(
      mainNav(page, isMobile).getByRole('link', { name: link, exact: true }),
    ).toHaveAttribute('aria-current', 'page');
  }
  expect(problems).toEqual([]);
});

test('teclado: «Saltar al contenido» es lo primero y lleva el foco al contenido', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Navegación por teclado: se prueba en escritorio.');
  await startAs(page, 'Viajera E2E');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Saltar al contenido' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main#contenido')).toBeFocused();
});

test('cerrar sesión pide confirmación: cancelar no borra nada y confirmar vuelve a la portada (D-20, D-21)', async ({
  page,
  isMobile,
}) => {
  const problems = await watch(page);
  await startAs(page, 'Viajera E2E');

  const openSignOut = async () => {
    if (isMobile) {
      await page
        .getByRole('navigation', { name: 'Navegación inferior' })
        .getByRole('link', { name: 'Perfil', exact: true })
        .click();
      await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    } else {
      await page.getByRole('button', { name: 'Menú del Viajero' }).click();
      await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
    }
  };

  await openSignOut();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByText('¿Cerrar sesión?')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await openSignOut();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/bienvenida$/);
  await page.reload();
  await expect(page).toHaveURL(/\/bienvenida$/);
  expect(problems).toEqual([]);
});

test('perfil: renombrar valida y guarda (RN-65)', async ({ page }) => {
  await startAs(page, 'Viajera E2E');
  await page.goto('/perfil');
  const name = page.getByLabel('Nombre');
  await name.fill('   ');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Escribe tu nombre para empezar.');
  await name.fill('Viajera Renombrada');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('status')).toHaveText('Nombre actualizado');
  await page.reload();
  await expect(page.getByRole('heading', { level: 2, name: 'Viajera Renombrada' })).toBeVisible();
});

test('notificaciones sin viajes: estados vacíos y campana sin badge (RN-66)', async ({ page }) => {
  const problems = await watch(page);
  await startAs(page, 'Viajera E2E');
  await expect(page.getByTestId('notification-badge')).toHaveCount(0);
  await expect(page.getByTestId('notification-bell')).toHaveAttribute(
    'aria-label',
    'Notificaciones',
  );
  await page.getByTestId('notification-bell').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Notificaciones' })).toBeVisible();
  await expect(
    page.getByText(
      'Cuando crees un viaje, aquí verás reservas pendientes, fechas cercanas y personas por confirmar.',
    ),
  ).toBeVisible();
  await expect(page.getByText('Aún no hay actividad.')).toBeVisible();
  expect(problems).toEqual([]);
});

test('enlace interno: el espacio del viaje abre la fase pedida (J24)', async ({ page }) => {
  await startAs(page, 'Viajera E2E');
  await page.goto('/viajes/demo/agenda');
  await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeAttached();
  const phases = page.getByRole('navigation', { name: 'Fases del viaje' });
  await expect(phases.getByRole('link', { name: 'Agenda' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await phases.getByRole('link', { name: 'Balance' }).click();
  await expect(phases.getByRole('link', { name: 'Balance' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('heading', { level: 1, name: 'Balance' })).toBeAttached();
});

test('el tema se aplica antes de Angular, persiste con la clave legacy y colorea la barra del navegador', async ({
  page,
}) => {
  const problems = await watch(page);
  await page.goto('/bienvenida');
  const html = page.locator('html');
  const themeColor = page.locator('meta[name="theme-color"]');
  await expect(html).toHaveAttribute('data-theme', 'obsidian');
  await expect(html).toHaveClass(/dark/);
  await expect(themeColor).toHaveAttribute('content', '#080D1A');

  await page.getByRole('button', { name: 'Cambiar a tema claro' }).click();
  await expect(html).toHaveAttribute('data-theme', 'daylight');
  await expect(themeColor).toHaveAttribute('content', '#F8FAFC');
  expect(await page.evaluate(() => localStorage.getItem('serbaros_traveler_theme_v1'))).toBe(
    'daylight',
  );

  // theme-boot.js aplica el tema guardado sin esperar a Angular: se comprueba con el bundle bloqueado.
  await page.route(/main-.*\.js$/, (route) => route.abort());
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'daylight');
  await expect(html).not.toHaveClass(/dark/);
  await expect(themeColor).toHaveAttribute('content', '#F8FAFC');
  await page.unroute(/main-.*\.js$/);

  expect(problems.filter((p) => !p.includes('net::ERR_FAILED'))).toEqual([]);
});

test('no se escriben cookies (ni en la cabecera ni en el perfil)', async ({ page, context }) => {
  await startAs(page, 'Viajera E2E');
  expect(await context.cookies()).toEqual([]);
});

test('móvil: la cabecera cabe en una fila y la navegación va por la barra inferior', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Cabecera y barra inferior de móvil.');
  await startAs(page, 'Viajera E2E');
  const header = page.locator('header').first();
  // Cabecera única en móvil: logo de Traveler a la izquierda y campana + configuración a la derecha, en 48px.
  const logoBox = await page.getByTestId('header-home-link').boundingBox();
  const bellBox = await page.getByTestId('notification-bell').boundingBox();
  const configBox = await page.getByRole('button', { name: 'Configuración' }).boundingBox();
  expect(logoBox).not.toBeNull();
  expect(bellBox).not.toBeNull();
  expect(configBox).not.toBeNull();
  expect(logoBox!.x).toBeLessThan(bellBox!.x);
  expect(bellBox!.x).toBeLessThan(configBox!.x);
  expect((await header.boundingBox())!.height).toBeLessThanOrEqual(56);
  // Sin desbordamiento horizontal.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  // La barra inferior lleva a cada sección y marca la activa.
  const bottom = page.getByRole('navigation', { name: 'Navegación inferior' });
  await expect(bottom).toBeVisible();
  for (const [link] of [
    ['Viajes', 'Mis viajes'],
    ['Finanzas', 'Finanzas'],
    ['Estadísticas', 'Estadísticas'],
    ['Perfil', 'Mi perfil'],
  ]) {
    await bottom.getByRole('link', { name: link, exact: true }).click();
    await expect(bottom.getByRole('link', { name: link, exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
  }
});

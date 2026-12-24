import { expect, test, type Page } from '@playwright/test';
import { sharedApi, signIn, TOKEN, TRIP, type SharedApi } from './shared-trip';

/** Roles e invitaciones (TV2-021) contra una API simulada: comprueba qué ofrece la app, no la API. */
const TABS = [
  'planificador/resumen',
  'planificador',
  'planificador/mapa',
  'planificador/integrantes',
  'planificador/grupos',
  'planificador/presupuesto',
  'planificador/accesos',
  'reservas',
  'agenda',
  'balance',
  'balance › Liquidar',
  'balance › Control de gastos',
  'balance › Grupos',
  'balance › Fondo',
];
const writes = (api: SharedApi) => api.calls.filter((call) => !call.startsWith('GET '));

async function openTab(page: Page, tab: string) {
  const [path, inner] = tab.split(' › ');
  await page.goto(`/viajes/${TRIP}/${path}`);
  await expect(page.getByText('Andalucía').first()).toBeAttached();
  if (inner) await page.getByRole('tab', { name: inner }).click();
  await page.waitForLoadState('networkidle');
}
/** Lo que se puede pulsar o cambiar ahora mismo, dentro del viaje o en la barra de acciones, sin repetir. */
const nextControl = (page: Page) =>
  page
    .locator('main')
    .locator('visible=true')
    .locator(
      'xpath=descendant-or-self::*[self::button or self::select or self::textarea or self::input or @role="menuitem"][not(@disabled)][not(@readonly)][not(@data-visto)][not(ancestor-or-self::*[@inert])]',
    )
    .filter({ visible: true })
    .first();
/** Formularios que un lector sí puede abrir. */
const OWN_FORMS = /Mis datos en este viaje/;

for (const tab of TABS) {
  test(`como lector, nada de lo que se ofrece en ${tab} escribe ni abre un formulario`, async ({
    page,
  }) => {
    const api = await sharedApi(page, { role: 'viewer' });
    await signIn(page);
    await openTab(page, tab);
    await expect(page.getByTestId('contextual-extended-fab')).toHaveCount(0);
    const opened: string[] = [];
    let steps = 0;
    while ((await nextControl(page).count()) > 0) {
      expect(++steps, 'el recorrido no termina').toBeLessThan(150);
      const control = nextControl(page);
      // En un solo paso: la cabecera compacta y el panel del mapa aparecen y tapan otros mientras se recorre.
      const label = await control.evaluate((element) => {
        element.setAttribute('data-visto', '');
        const name = element.getAttribute('aria-label') ?? element.textContent?.trim() ?? '';
        if (name === 'Salir del viaje') return name;
        const typed = element as HTMLInputElement | HTMLSelectElement;
        const isTyped =
          element.tagName !== 'BUTTON' &&
          !/checkbox|radio|file|button/.test(typed.type ?? 'button');
        if (isTyped) {
          if (typed instanceof HTMLSelectElement) typed.selectedIndex = typed.options.length - 1;
          else typed.value = typed.type === 'date' ? '2027-04-12' : '1';
          typed.dispatchEvent(new Event('input', { bubbles: true }));
          typed.dispatchEvent(new Event('change', { bubbles: true }));
        } else if (typed.type !== 'file') {
          (element as HTMLElement).click();
        }
        return name;
      });
      const forms = page
        .locator('[role=dialog]:has(form), [role=alertdialog]')
        .filter({ visible: true });
      for (const text of await forms.allInnerTexts()) {
        if (!OWN_FORMS.test(text)) opened.push(`${label}: ${text.slice(0, 60)}`);
      }
      await page.keyboard.press('Escape');
      expect(page.url(), label).toContain(`/viajes/${TRIP}/`);
    }
    await page.waitForLoadState('networkidle');
    expect(opened).toEqual([]);
    // La ruta que mira cada persona es suya (`plan.my-view`).
    expect(writes(api).filter((call) => call !== 'PUT /my-state')).toEqual([]);
    expect(steps).toBeGreaterThan(0);
  });
}

test('un editor cambia el viaje, pero no lo que decide quien administra', async ({ page }) => {
  await sharedApi(page, { role: 'editor' });
  await signIn(page);
  await openTab(page, 'reservas');
  await expect(page.getByTestId('contextual-extended-fab')).toHaveCount(1);
  await expect(page.getByTestId('sync-route-btn')).toBeVisible();
  await expect(page.getByRole('button', { name: /Ver estado de aprobación/ })).toHaveCount(0);

  await openTab(page, 'balance');
  await expect(page.getByTestId('balance-rates-btn')).toHaveCount(0);
  await openTab(page, 'balance › Liquidar');
  // Solo el pago que registró.
  await expect(page.getByTestId('payment-delete-btn')).toHaveCount(1);
  await openTab(page, 'balance › Fondo');
  await expect(page.getByTestId('fund-contribute-btn').first()).toBeAttached();
  await expect(page.getByTestId('fund-toggle-close-btn')).toHaveCount(0);
  await expect(page.getByTestId('fund-delete-contrib-btn')).toHaveCount(1);

  await openTab(page, 'planificador/integrantes');
  await expect(page.getByRole('button', { name: /Eliminar/ })).toHaveCount(0);
});

test('un editor no puede aprobar el viaje', async ({ page }) => {
  await sharedApi(page, { role: 'editor', approved: false });
  await signIn(page);
  await openTab(page, 'reservas');
  await expect(page.getByText('Solo quien administra el viaje puede aprobarlo.')).toBeVisible();
});

test('el modal «Editar viaje» abierto por su dirección no deja editar a un lector', async ({
  page,
}) => {
  await sharedApi(page, { role: 'viewer' });
  await signIn(page);
  await page.goto(`/viajes/${TRIP}/planificador(modal:editar-viaje/${TRIP})`);
  await expect(page.getByText('Solo quien administra el viaje puede cambiar')).toBeVisible();
});

test('cada persona cambia sus datos personales y nada más de su ficha', async ({ page }) => {
  const api = await sharedApi(page, { role: 'viewer' });
  await signIn(page);
  await openTab(page, 'planificador/integrantes');
  await page.getByRole('button', { name: 'Mis datos' }).click();
  await expect(page.locator('#mine-document')).toHaveValue('X0000001T');
  await page.locator('#mine-document').fill('X0000002T');
  await page.getByRole('button', { name: 'Guardar mis datos' }).click();
  await expect.poll(() => writes(api)).toHaveLength(1);
  expect(writes(api)[0]).toMatch(/personal-data$/);
});

test('si le quitan permisos, la app deja de ofrecerlos aunque el viaje no cambie de versión', async ({
  page,
}) => {
  const api = await sharedApi(page, { role: 'owner' });
  await signIn(page);
  await openTab(page, 'planificador/integrantes');
  await expect(page.getByRole('button', { name: /Eliminar/ }).first()).toBeVisible();
  api.role = 'viewer';
  await page
    .getByRole('navigation', { name: 'Secciones del Planificador' })
    .getByText('Accesos')
    .click();
  await expect(page.getByTestId('access-people')).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Secciones del Planificador' })
    .getByText('Integrantes')
    .click();
  await expect(page.getByRole('button', { name: 'Mis datos' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Eliminar/ })).toHaveCount(0);
});

test('quien administra invita, confirma quién es quién y cambia un rol', async ({
  page,
  isMobile,
}) => {
  const api = await sharedApi(page, { role: 'owner' });
  await signIn(page);
  await openTab(page, 'planificador/accesos');

  const pending = page.getByTestId('access-pending');
  await expect(pending).toContainText('carla@example.com');
  await pending.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('carla@example.com');
  await page.getByTestId('confirm-dialog-ok').click();
  await expect(pending).toHaveCount(0);
  await expect(page.getByText('carla@example.com')).toHaveCount(0);

  await page.getByRole('button', { name: 'Cambiar la gestión del viaje de Carla' }).click();
  await page.getByRole('radio', { name: /Colabora/ }).check();
  await page.getByRole('dialog').getByRole('button', { name: 'Cambiar gestión' }).click();
  await expect(page.getByTestId('access-status')).toHaveText('Gestión del viaje cambiada');
  expect(Object.entries(api.bodies).find(([call]) => call.endsWith('/role'))?.[1]).toEqual({
    role: 'editor',
  });

  await page
    .getByRole('button', { name: isMobile ? /Invitar/ : 'Invitar' })
    .filter({ visible: true })
    .first()
    .click();
  await page.getByRole('button', { name: 'Crear enlace' }).click();
  await expect(page.getByLabel('Enlace de la invitación')).toHaveValue(
    new RegExp(`/invitacion#${TOKEN}$`),
  );
  await page.getByRole('button', { name: 'Hecho' }).click();
  await page.reload();
  await expect(page.getByTestId('access-people')).toBeVisible();
  await expect(page.getByTestId('access-link')).toHaveCount(0);
});

test('salir del viaje lo quita de la lista', async ({ page }) => {
  await sharedApi(page, { role: 'viewer' });
  await signIn(page);
  await openTab(page, 'planificador/accesos');
  await page.getByRole('button', { name: 'Salir del viaje' }).click();
  await page.getByTestId('confirm-dialog-ok').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis viajes' })).toBeAttached();
  await expect(page.getByText('Andalucía')).toHaveCount(0);
});

test('aceptar una invitación en un dispositivo nuevo, sin dejar rastro del enlace', async ({
  page,
}) => {
  const api = await sharedApi(page, { role: null, name: null });
  await page.goto('about:blank');
  await page.goto(`/invitacion#${TOKEN}`);
  await expect(page.getByRole('heading', { name: 'Te han invitado a un viaje' })).toBeVisible();
  await expect(page).toHaveURL(/\/invitacion$/);
  expect(api.calls).toEqual([]);
  await page.getByRole('button', { name: 'Entrar o crear una cuenta' }).click();
  await page.getByPlaceholder('¿Cómo te llamas?').fill('Bea');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Ana te invita a «Andalucía»' })).toBeVisible();
  await expect(page.getByText('podrá ver el correo de tu cuenta')).toBeVisible();
  expect(writes(api)).not.toContain('POST /invitations/accept');
  await page.getByRole('button', { name: 'Aceptar y entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Ya estás en el viaje' })).toBeVisible();
  await page.getByRole('button', { name: 'Abrir el viaje' }).click();
  await expect(page).toHaveURL(new RegExp(`/viajes/${TRIP}`));
  await expect(page.getByText('Andalucía').first()).toBeAttached();

  expect(api.bodies['POST /invitations/accept']).toEqual({ token: TOKEN });
  expect(
    api.urls.filter(
      (url) => new URL(url).search.includes(TOKEN) || url.split('#')[0]!.includes(TOKEN),
    ),
  ).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain(TOKEN);
  for (let i = 0; i < 4 && page.url() !== 'about:blank'; i++) {
    await page.goBack().catch(() => null);
    expect(page.url()).not.toContain(TOKEN);
  }
});

test('un segundo enlace en la misma pestaña sustituye al primero', async ({ page }) => {
  const api = await sharedApi(page, { role: null });
  await signIn(page);
  await page.goto(`/invitacion#${TOKEN}`);
  await expect(page.getByRole('heading', { name: 'Ana te invita a «Andalucía»' })).toBeVisible();
  const other = `B${TOKEN.slice(1)}`;
  await page.evaluate((token) => (location.hash = token), other);
  await expect.poll(() => api.bodies['POST /invitations/preview']).toEqual({ token: other });
  await expect(page).toHaveURL(/\/invitacion$/);
  await expect(page.getByRole('heading', { name: 'Ana te invita a «Andalucía»' })).toBeVisible();
});

test('si no se pudo entrar, se cuenta una vez y la invitación sigue esperando', async ({
  page,
}) => {
  await sharedApi(page, { role: null });
  await page.goto(`/invitacion#${TOKEN}`);
  await expect(page.getByRole('heading', { name: 'Te han invitado a un viaje' })).toBeVisible();
  await page.goto('/invitacion?authError=LOGIN_EXPIRED');
  await expect(page.getByTestId('account-banner')).toContainText('demasiado tiempo');
  await expect(page).toHaveURL(/\/invitacion$/);
  await expect(page.getByRole('heading', { name: 'Te han invitado a un viaje' })).toBeVisible();
});

test('una invitación que no vale se olvida; un fallo de red, no', async ({ page }) => {
  const api = await sharedApi(page, { role: null });
  await signIn(page);
  await page.goto(`/invitacion#${TOKEN}`);
  await expect(page.getByRole('heading', { name: /te invita/ })).toBeVisible();
  api.session = 'offline';
  await page.getByRole('button', { name: 'Aceptar y entrar' }).click();
  await expect(page.getByRole('heading', { name: 'No se ha podido abrir' })).toBeVisible();
  api.session = 'open';
  api.invitation = 'not-valid';
  await page.getByRole('button', { name: 'Reintentar' }).last().click();
  await expect(page.getByRole('heading', { name: 'Esta invitación ya no vale' })).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'No hay ninguna invitación abierta' }),
  ).toBeVisible();
});

test('sin cuentas en este despliegue, lo dice y no llama a la API', async ({ page }) => {
  const api = await sharedApi(page, {}, false);
  await page.goto(`/invitacion#${TOKEN}`);
  await expect(page.getByRole('heading', { name: 'Aquí no hay cuentas' })).toBeVisible();
  expect(api.calls).toEqual([]);
});

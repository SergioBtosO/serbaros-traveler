import AxeBuilder from '@axe-core/playwright';
import { snapshotOf } from './shared-trip';
import { expect, test, type Page, type Route } from '@playwright/test';

/**
 * Acceso con cuenta (TV2-020) contra una API simulada: comprueba qué hace la app, no la API. El acceso
 * real con Logto se prueba a mano (docs/architecture/backend/07, §2).
 */
/** Como Logto en local: vuelve con `state`, y la app no ve de qué página viene. */
const PROVIDER_EXIT = 'https://acceso.example/fin?client_id=app';
const TRIP = '00000000-0000-4000-8000-00000000a001';
const ROUTE = '00000000-0000-4000-8000-00000000c001';
const now = '2026-12-01T10:00:00.000Z';
const page = { items: [], nextCursor: null };
/** El almacén que permite la CSP de las pruebas (`playwright.config.ts`). */
const STORAGE = 'https://archivos.example';
interface StoredFile {
  readonly fileId: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  status: 'pending' | 'ready';
}

interface UploadBody {
  bundle: {
    trip: {
      id: string;
      definition: { title: string };
      members: { id: string }[];
      coverFileId: string | null;
    };
    files: Omit<StoredFile, 'status'>[];
    personalData: unknown[];
  };
  netBalances: unknown[];
}

function api() {
  const state = {
    session: 'none' as 'none' | 'open' | 'expired' | 'offline',
    name: 'Ana' as string | null,
    trips: [] as { id: string; definition: { title: string }; [key: string]: unknown }[],
    calls: [] as string[],
    uploads: [] as { key: string; body: UploadBody }[],
    /** Qué hace la API con las subidas: `lost` las guarda y no responde. */
    files: new Map<string, StoredFile>(),
    /** Bytes recibidos por el almacén, por archivo. */
    stored: new Map<string, number>(),
    storage: 'up' as 'up' | 'down',
    upload: 'store' as 'store' | 'lost' | 'taken',
  };
  const trip = (id: string, definition: { title: string }, member: string) => ({
    id,
    version: 1,
    definition,
    budgetGoal: null,
    cover: null,
    fieldsConfig: {},
    members: [
      {
        id: member,
        name: 'Ana',
        alias: '',
        role: 'leader',
        status: 'confirmed',
        color: '#10b981',
        livesIn: { kind: 'none' },
        itinerary: {
          startPoint: { kind: 'none' },
          joinPoint: { kind: 'none' },
          leavePoint: { kind: 'none' },
          returnTo: '',
        },
      },
    ],
    origins: [],
    groups: [],
    myAccess: { role: 'owner', memberId: member },
    createdAt: now,
    updatedAt: now,
  });
  const membership = {
    userId: '00000000-0000-4000-8000-00000000b001',
    version: 1,
    displayName: 'Ana',
    role: 'owner',
    memberId: null,
    isMe: true,
    joinedAt: now,
  };
  const reads: Record<string, unknown> = {
    plan: {
      tripId: TRIP,
      version: 1,
      agendaRouteId: ROUTE,
      routes: [{ id: ROUTE, name: 'Ruta', createdAt: now, stops: [] }],
      paintedCountries: [],
      budget: { tier: 'mid', displayCurrency: 'EUR' },
      routeStyle: {},
    },
    'my-state': { editingRouteId: ROUTE, source: 'agenda-fallback' },
    'booking-gate': { version: 1, checklist: [] },
    'booking-items': page,
    payments: page,
    'common-fund': { version: null, closed: false, contributions: [] },
    'exchange-rates': { version: null, overrides: {} },
    'agenda-entries': page,
    experiences: page,
    memberships: { items: [membership], nextCursor: null },
  };
  const problem = (route: Route, status: number, code: string) =>
    route.fulfill({
      status,
      contentType: 'application/problem+json',
      body: JSON.stringify({ code }),
    });

  const handle = async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api/v1', '');
    state.calls.push(`${request.method()} ${path}`);
    if (path === '/api/auth/login') {
      state.session = 'open';
      return route.fulfill({
        status: 302,
        headers: { location: url.searchParams.get('returnTo')! },
      });
    }
    if (state.session === 'offline') return route.abort();
    if (path === '/api/auth/logout') {
      state.session = 'none';
      return route.fulfill({ json: { logoutUrl: PROVIDER_EXIT } });
    }
    if (state.session !== 'open') return problem(route, 401, 'SESSION_EXPIRED');
    if (path === '/me') {
      if (request.method() === 'PATCH') state.name = request.postDataJSON().displayName;
      return route.fulfill({
        json: {
          id: '00000000-0000-4000-8000-00000000b001',
          version: 1,
          displayName: state.name,
          email: 'ana@example.com',
          createdAt: now,
        },
      });
    }
    if (path === '/trips' && request.method() === 'POST') {
      const body = request.postDataJSON();
      const created = trip(body.id, body.definition, body.organizer?.memberId ?? body.id);
      state.trips.push(created);
      return route.fulfill({ status: 201, json: created });
    }
    if (path === '/trips') {
      return route.fulfill({ json: { items: state.trips, nextCursor: null } });
    }
    if (path === '/trip-snapshots') {
      const ids = url.searchParams.get('ids')!.split(',');
      const items = state.trips
        .filter((t) => ids.includes(t.id))
        .map((t) => snapshotOf(t, (name) => reads[name]));
      return route.fulfill({ json: { items } });
    }
    const received = {
      alreadyInAccount: false,
      notices: [],
      pendingFiles: [],
      status: 'completed',
    };
    if (path === '/trip-imports') {
      if (state.upload === 'taken') return problem(route, 409, 'IMPORT_NOT_AVAILABLE');
      const body = request.postDataJSON() as UploadBody;
      state.uploads.push({ key: request.headers()['idempotency-key'], body });
      const { id, definition, members } = body.bundle.trip;
      if (!state.trips.some((t) => t.id === id)) {
        const cover = body.bundle.trip.coverFileId;
        for (const { fileId, mimeType, sizeBytes } of body.bundle.files) {
          state.files.set(fileId, { fileId, mimeType, sizeBytes, status: 'pending' });
        }
        state.trips.push({
          ...trip(id, definition, members[0].id),
          cover: cover && state.files.get(cover),
        });
      }
      if (state.upload === 'lost') return route.abort();
      return route.fulfill({ status: 201, json: { tripId: id, createdAt: now, ...received } });
    }
    const [, , id, part] = path.split('/');
    const found = state.trips.find((t) => t.id === id);
    if (!found) return problem(route, 404, 'TRIP_NOT_FOUND');
    if (path.startsWith('/trip-imports/')) {
      return route.fulfill({ json: { tripId: id, createdAt: now, ...received } });
    }
    if (!part && request.method() === 'DELETE') {
      state.trips.splice(state.trips.indexOf(found), 1);
      return route.fulfill({ status: 204 });
    }
    if (part === 'uploads') {
      const { fileId, mimeType, sizeBytes } = request.postDataJSON() as StoredFile;
      if (!state.files.has(fileId)) {
        state.files.set(fileId, { fileId, mimeType, sizeBytes, status: 'pending' });
      }
      const headers = { 'Content-Type': mimeType };
      const json = { fileId, method: 'PUT', url: `${STORAGE}/${fileId}?firma=x`, headers };
      return route.fulfill({ status: 201, json: { ...json, expiresAt: now } });
    }
    if (part === 'files') {
      const file = state.files.get(path.split('/')[4])!;
      if (path.endsWith('/verify')) {
        if (state.stored.get(file.fileId) !== file.sizeBytes) {
          return problem(route, 409, 'FILE_NOT_READY');
        }
        file.status = 'ready';
        return route.fulfill({ json: file });
      }
      const json = { url: `${STORAGE}/${file.fileId}?firma=y`, mimeType: file.mimeType };
      return route.fulfill({ json: { ...json, expiresAt: now } });
    }
    if (part === 'cover') {
      const { fileId } = request.postDataJSON() as { fileId: string | null };
      const version = (found['version'] as number) + 1;
      Object.assign(found, { version, cover: fileId && state.files.get(fileId) });
      return route.fulfill({ json: found });
    }
    if (part === 'duplicate') {
      const { newTripId, title } = request.postDataJSON() as { newTripId: string; title: string };
      const copy = { ...found, id: newTripId, version: 1, definition: { title } };
      state.trips.push(copy);
      return route.fulfill({ status: 201, json: copy });
    }
    if (part === 'my-link') return route.fulfill({ json: membership });
    if (!part) return route.fulfill({ json: found });
    if (part in reads) return route.fulfill({ json: reads[part] });
    return problem(route, 404, 'RESOURCE_NOT_FOUND');
  };
  const storage = async (route: Route) => {
    if (state.storage === 'down') return route.abort();
    const request = route.request();
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    const fileId = new URL(request.url()).pathname.slice(1);
    if (request.method() === 'PUT') {
      // Los archivos de la prueba son de bytes, y Playwright no los entrega: basta con que lleguen.
      state.stored.set(fileId, state.files.get(fileId)!.sizeBytes);
      return route.fulfill({ status: 200, headers });
    }
    if (request.method() === 'GET') {
      return route.fulfill({ path: 'public/apple-touch-icon.png', headers });
    }
    return route.fulfill({
      status: 204,
      headers: { ...headers, 'Access-Control-Allow-Methods': 'PUT, GET' },
    });
  };
  return { state, handle, trip, storage };
}

async function open(page: Page, accountEnabled: boolean) {
  const { state, handle, trip, storage } = api();
  await page.route('**/config/environment.json', (route) =>
    route.fulfill({ json: { environment: 'production', accountEnabled } }),
  );
  await page.route(/\/api\//, handle);
  await page.route(`${STORAGE}/**`, storage);
  await page.route(
    (url) => url.href.startsWith(PROVIDER_EXIT),
    (route) => {
      const back = new URL('/', page.url());
      const state = new URL(route.request().url()).searchParams.get('state');
      if (state) back.searchParams.set('state', state);
      return route.fulfill({
        contentType: 'text/html',
        headers: { 'referrer-policy': 'no-referrer' },
        body: `<script>location.replace(${JSON.stringify(back.href)})</script>`,
      });
    },
  );
  await page.goto('/');
  await expect(page).toHaveURL(/\/bienvenida$/);
  return { state, trip };
}
const enter = (page: Page) =>
  page.getByRole('button', { name: 'Entrar o crear una cuenta' }).click();
const home = (page: Page) => page.getByRole('heading', { level: 1, name: 'Mis viajes' });

test('con las cuentas apagadas la app es la de siempre y no llama a la API', async ({ page }) => {
  const { state } = await open(page, false);
  await expect(page.getByRole('button', { name: 'Entrar o crear una cuenta' })).toHaveCount(0);
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill('Luis');
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(home(page)).toBeAttached();
  await page.goto('/perfil');
  await expect(page.locator('#profile-name, input').first()).toHaveValue('Luis');
  await expect(page.getByRole('button', { name: 'Entrar o crear una cuenta' })).toHaveCount(0);
  expect(state.calls).toEqual([]);
});

test('entrar, crear en la cuenta, recargar el viaje y salir', async ({ page }) => {
  const { state } = await open(page, true);
  state.name = null;
  await enter(page);
  await page.getByRole('heading', { name: /¿Cómo te llamas\?/ }).waitFor();
  await page.getByPlaceholder('¿Cómo te llamas?').fill('Ana');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(home(page)).toBeAttached();

  await page.goto('/viajes/nuevo');
  await expect(page.getByRole('radio', { name: /En mi cuenta/ })).toBeChecked();
  await page.locator('#trip-title').fill('Lisboa');
  const next = page.getByRole('button', { name: 'Siguiente' });
  if (await next.isVisible()) await next.click();
  await page.getByRole('button', { name: 'Iniciar viaje' }).click();
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}/);
  expect([...state.files.values()].map((file) => file.status)).toEqual(['ready']);
  await page.reload();
  await expect(page.getByText('Lisboa').first()).toBeVisible();
  await page.goto('/viajes');
  await expect(page.getByText('En tu cuenta', { exact: true })).toBeVisible();

  await page.goto('/perfil');
  await expect(page.getByTestId('account-status')).toContainText('ana@example.com');
  await page.getByRole('main').getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.getByTestId('confirm-dialog-ok').click();
  await expect(page).toHaveURL(/\/bienvenida$/);
  expect(state.calls).toContain('POST /api/auth/logout');
  await expect(page.getByTestId('account-banner')).toHaveCount(0);

  const calls = state.calls.length;
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill('Luis');
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(home(page)).toBeAttached();
  await expect(page.getByText('Lisboa')).toHaveCount(0);
  expect(state.calls.slice(calls)).toEqual([]);
});

test('al estrenar la cuenta, cambiar el nombre cambia también el Viajero y sus viajes', async ({
  page,
}) => {
  const { state } = await open(page, true);
  state.name = null;
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill('Ana Pérez');
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(home(page)).toBeAttached();
  await page.goto('/viajes/nuevo');
  await page.locator('#trip-title').fill('Lisboa');
  const next = page.getByRole('button', { name: 'Siguiente' });
  if (await next.isVisible()) await next.click();
  await page.getByRole('button', { name: 'Iniciar viaje' }).click();
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}/);
  const trip = new URL(page.url()).pathname.split('/')[2];

  await page.goto('/perfil');
  await enter(page);
  const name = page.getByPlaceholder('¿Cómo te llamas?');
  await expect(name).toHaveValue('Ana Pérez');
  await name.fill('Ana Ruiz');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(home(page)).toBeAttached();
  expect(state.name).toBe('Ana Ruiz');
  await page.goto('/perfil');
  await expect(page.locator('#profile-name, input').first()).toHaveValue('Ana Ruiz');
  await page.goto(`/viajes/${trip}/planificador/integrantes`);
  await expect(page.getByRole('main')).toContainText('Ana Ruiz');
  await expect(page.getByText('Ana Pérez')).toHaveCount(0);
});

test('un viaje de otro dispositivo se abre por su dirección; caducada o sin red, lo dice', async ({
  page,
}) => {
  const { state, trip } = await open(page, true);
  await enter(page);
  await expect(home(page)).toBeAttached();
  state.trips.push(
    trip(TRIP, { title: 'Oporto', ...dates }, '00000000-0000-4000-8000-00000000d001'),
  );
  await page.goto(`/viajes/${TRIP}/planificador`);
  await expect(page.getByText('Oporto').first()).toBeVisible();

  state.session = 'expired';
  await page.reload();
  const banner = page.getByTestId('account-banner');
  await expect(banner).toContainText('Tu sesión ha caducado');
  await expect(page.getByText('Ahora no se puede abrir este viaje')).toBeVisible();
  await banner.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('Oporto').first()).toBeVisible();

  state.session = 'offline';
  await page.reload();
  await expect(banner).toContainText('Sin conexión.');
  state.session = 'open';
  await banner.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByText('Oporto').first()).toBeVisible();
  await expect(banner).toHaveCount(0);
});

test('un fallo de la pantalla de acceso se cuenta una vez', async ({ page }) => {
  await open(page, true);
  await page.goto('/viajes?authError=PROVIDER_UNAVAILABLE');
  await expect(page.getByTestId('account-banner')).toContainText('no responde ahora');
  await expect(page).toHaveURL(/\/bienvenida$/);
  await page.reload();
  await expect(page.getByTestId('account-banner')).toHaveCount(0);
});

const dates = {
  startDate: null,
  endDate: null,
  membersMin: 1,
  membersMax: 4,
  baseCurrency: 'EUR',
};

/** Un viaje hecho en este dispositivo antes de entrar en la cuenta. */
async function deviceTrip(page: Page, title: string) {
  const { state } = await open(page, true);
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill('Ana');
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(home(page)).toBeAttached();
  await page.goto('/viajes/nuevo');
  await page.locator('#trip-title').fill(title);
  const next = page.getByRole('button', { name: 'Siguiente' });
  if (await next.isVisible()) await next.click();
  await page.getByRole('button', { name: 'Iniciar viaje' }).click();
  await expect(page).toHaveURL(/\/viajes\/[0-9a-f-]{36}/);
  const id = /[0-9a-f-]{36}/.exec(page.url())![0];
  await page.goto('/perfil');
  await enter(page);
  await expect(page.getByTestId('account-status')).toContainText('ana@example.com');
  await page.goto('/viajes');
  await page.getByRole('button', { name: `Acciones del viaje ${title}` }).click();
  await page.getByRole('menuitem', { name: `Subir a tu cuenta ${title}` }).click();
  await expect(page).toHaveURL(`/subir/${id}`);
  await expect(page.getByTestId('upload-send')).toBeEnabled();
  return { state, id };
}
async function leave(page: Page) {
  await page.goto('/perfil');
  await page.getByRole('main').getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.getByTestId('confirm-dialog-ok').click();
  await expect(page).toHaveURL(/\/bienvenida$/);
}

test('subir un viaje: queda en la cuenta y el original, en solo lectura al salir', async ({
  page,
}) => {
  const { state, id } = await deviceTrip(page, 'Lisboa');
  await page.getByTestId('upload-me').selectOption({ index: 1 });
  await page.getByTestId('upload-send').click();
  await expect(page.getByTestId('upload-done')).toContainText('ya está en tu cuenta');
  expect(state.uploads).toHaveLength(1);
  expect(state.uploads[0].body.netBalances).toHaveLength(1);
  expect(state.calls).toContain(`PUT /trips/${id}/my-link`);
  await page.goto('/viajes');
  await expect(page.getByText('En tu cuenta', { exact: true })).toHaveCount(1);

  await leave(page);
  await page.getByPlaceholder('¿Cómo te llamas?').first().fill('Ana');
  await page.getByRole('button', { name: 'Comienza a planificar' }).first().click();
  await expect(home(page)).toBeAttached();
  await page.goto(`/viajes/${id}/planificador`);
  await expect(page.getByTestId('trip-uploaded-notice')).toBeVisible();
  await page.goto('/viajes');
  await expect(page.getByText('Subido · solo lectura')).toBeVisible();
});

test('los adjuntos se envían al subir; si se corta, se sigue desde el menú (TV2-027)', async ({
  page,
}) => {
  const { state, id } = await deviceTrip(page, 'Lisboa');
  await expect(page.getByTestId('upload-attachments')).toBeChecked();
  state.storage = 'down';
  await page.getByTestId('upload-send').click();
  await expect(page.getByTestId('upload-done')).toBeVisible();
  const files = page.getByTestId('upload-files');
  await expect(files).toContainText('1 adjunto sin enviar');
  expect([...state.files.values()].map((file) => file.status)).toEqual(['pending']);

  state.storage = 'up';
  await page.goto('/viajes');
  await page.getByRole('button', { name: 'Acciones del viaje Lisboa' }).click();
  await page.getByRole('menuitem', { name: 'Subir los adjuntos de Lisboa' }).click();
  await expect(page).toHaveURL(`/subir/${id}`);
  await page.getByTestId('upload-files-send').click();
  await expect(files).toContainText('1 adjunto en tu cuenta');
  await page.reload();
  await expect(files).toContainText('No falta ningún adjunto');
  await page.goto('/viajes');
  await expect(page.locator('img[src^="blob:"]').first()).toBeVisible();
});

test('un viaje subido sin adjuntos los puede recibir después (TV2-027)', async ({ page }) => {
  const { state, id } = await deviceTrip(page, 'Lisboa');
  await page.getByTestId('upload-attachments').uncheck();
  await page.getByTestId('upload-send').click();
  await expect(page.getByTestId('upload-done')).toBeVisible();
  expect(state.uploads[0].body.bundle.files).toEqual([]);
  await page.goto(`/subir/${id}`);
  await expect(page.getByTestId('upload-files')).toContainText('1 adjunto de este dispositivo');
  await page.getByTestId('upload-files-send').click();
  await expect(page.getByTestId('upload-files')).toContainText('1 adjunto en tu cuenta');
  expect(state.trips[0]['cover']).toMatchObject({ status: 'ready' });
});

test('duplicar un viaje de la cuenta crea otro en la cuenta (TV2-027)', async ({ page }) => {
  const { state } = await deviceTrip(page, 'Lisboa');
  await page.getByTestId('upload-send').click();
  await expect(page.getByTestId('upload-files')).toContainText('en tu cuenta');
  await page.goto('/viajes');
  await page.getByRole('button', { name: 'Acciones del viaje Lisboa' }).click();
  await page.getByRole('menuitem', { name: 'Duplicar viaje Lisboa' }).click();
  await expect(page.getByText('Lisboa (Copia)').first()).toBeVisible();
  await expect(page.getByText('En tu cuenta', { exact: true })).toHaveCount(2);
  expect(state.trips).toHaveLength(2);
});

test('una subida sin respuesta se repite con la misma clave y los mismos datos', async ({
  page,
}) => {
  const { state } = await deviceTrip(page, 'Lisboa');
  state.upload = 'lost';
  await page.getByTestId('upload-send').click();
  await expect(page.getByTestId('upload-unanswered')).toBeVisible();
  state.upload = 'store';
  await page.getByRole('button', { name: 'Repetir' }).click();
  await expect(page.getByTestId('upload-done')).toBeVisible();
  // El cliente ya repite una vez por su cuenta antes de decir que no hay respuesta.
  expect(state.uploads).toHaveLength(3);
  for (const again of state.uploads) expect(again).toEqual(state.uploads[0]);
});

test('borrado en la cuenta, el original reaparece y se puede volver a subir', async ({ page }) => {
  const { state, id } = await deviceTrip(page, 'Lisboa');
  await page.getByTestId('upload-send').click();
  await expect(page.getByTestId('upload-done')).toBeVisible();

  await page.goto('/viajes');
  await page.getByRole('button', { name: 'Acciones del viaje Lisboa' }).click();
  await page.getByRole('menuitem', { name: /Eliminar/ }).click();
  await expect(page.getByRole('alertdialog')).toContainText('se queda aquí');
  await page.getByTestId('confirm-dialog-ok').click();
  await expect(page.getByText('Subido · solo lectura')).toBeVisible();
  expect(state.trips).toEqual([]);

  await page.goto(`/subir/${id}`);
  await expect(page.getByTestId('upload-again')).toBeVisible();
  await page.getByRole('button', { name: 'Subir otra vez' }).click();
  await expect(page.getByTestId('upload-done')).toBeVisible();
  expect(state.uploads[1].key).not.toBe(state.uploads[0].key);
});

test('si el viaje es de otra cuenta, se puede subir una copia', async ({ page }) => {
  const { state, id } = await deviceTrip(page, 'Lisboa');
  state.upload = 'taken';
  await page.getByTestId('upload-send').click();
  await expect(page.getByTestId('upload-taken')).toBeVisible();
  state.upload = 'store';
  await page.getByRole('button', { name: 'Preparar una copia' }).click();
  await expect(page).not.toHaveURL(`/subir/${id}`);
  await page.getByTestId('upload-send').click();
  await expect(page.getByTestId('upload-done')).toBeVisible();
  expect(state.uploads[0].body.bundle.trip.id).not.toBe(id);
});

test('lo que impide subir un viaje se explica y lleva a arreglarlo', async ({ page }) => {
  const { state, id } = await deviceTrip(page, 'Lisboa');
  // Datos antiguos: un título que ya no cabe y un pagador que no está en el viaje.
  await page.evaluate(async (tripId) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('serbaros-traveler');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const at = '2026-12-01T10:00:00.000Z';
    const ghost = '00000000-0000-4000-8000-0000000000ff';
    const item = (n: number, title: string) => ({
      id: `00000000-0000-4000-8000-00000000e00${n}`,
      tripId,
      schemaVersion: 1,
      version: 1,
      createdAt: at,
      updatedAt: at,
      data: {
        category: 'activities',
        status: 'paid',
        cost: { amountMinor: 500, currency: 'EUR' },
        payer: { kind: 'member', memberId: ghost },
        participants: { mode: 'auto', ids: [] },
        startDate: null,
        endDate: null,
        title,
        url: null,
        location: '',
        code: 'ABC',
        notes: '',
        source: null,
        routeStopRef: null,
        manuallyEdited: false,
      },
    });
    const tx = db.transaction('bookingItems', 'readwrite');
    tx.objectStore('bookingItems').put(item(1, 'Museo'));
    tx.objectStore('bookingItems').put(item(2, 'x'.repeat(130)));
    await new Promise((resolve) => (tx.oncomplete = resolve));
    db.close();
  }, id);
  await page.reload();
  const problems = page.getByTestId('upload-problems');
  await expect(problems).toContainText('130 caracteres. El máximo es 120.');
  await expect(page.getByTestId('upload-send')).toBeDisabled();
  await page.getByTestId('upload-corrections').getByText('2 arreglos').click();
  await expect(page.getByTestId('upload-corrections')).toContainText('queda sin pagador');
  await expect(page.getByTestId('upload-codes')).toBeChecked();
  const { violations } = await new AxeBuilder({ page }).include('main').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);

  await problems.getByRole('button', { name: 'Ir a arreglarlo' }).click();
  await expect(page).toHaveURL(new RegExp(`/viajes/${id}/reservas`));
  expect(state.uploads).toEqual([]);
});

test('con 45 viajes en la cuenta el inicio hace pocas peticiones', async ({ page }) => {
  const { state, trip } = await open(page, true);
  for (let i = 0; i < 45; i++) {
    const id = `00000000-0000-4000-8000-0000000${String(10000 + i)}`;
    state.trips.push(trip(id, { title: `Viaje ${i}`, ...dates }, id.replace('8000', '9000')));
  }
  await enter(page);
  await expect(page.getByText('Viaje 44').first()).toBeAttached();
  await page.waitForLoadState('networkidle');
  const count = () => {
    const calls = state.calls.splice(0);
    return {
      bloque: calls.filter((c) => c === 'GET /trip-snapshots').length,
      // La copia sin conexión completa después, y despacio, lo que el inicio no usa.
      sueltas: calls.filter(
        (c) => /^GET \/trips\/.+/.test(c) && !/agenda|experien|activity/.test(c),
      ),
      todas: calls.length,
    };
  };
  const first = count();
  expect(first.bloque).toBe(3);
  expect(first.sueltas).toEqual([]);
  expect(first.todas).toBeLessThan(15);

  // Recargar olvida lo leído, pero no vuelve al límite de antes: eran más de 360.
  await page.reload();
  await expect(page.getByText('Viaje 44').first()).toBeAttached();
  await page.waitForLoadState('networkidle');
  const second = count();
  expect(second.bloque).toBe(3);
  expect(second.sueltas).toEqual([]);
});

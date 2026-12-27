import { expect, type Page, type Route } from '@playwright/test';
import type { Schemas } from '../src/app/shared/infrastructure/http/traveler-api';

/**
 * API simulada con un viaje compartido que tiene de todo (TV2-021). Los tipos salen del contrato: si cambia,
 * no compila. Datos sintéticos.
 */
const uuid = (tail: string) => `00000000-0000-4000-8000-${tail.padStart(12, '0')}`;
export const TRIP = uuid('a001');
export const TOKEN = 'synthetic-invitation-for-tests'.padEnd(43, '0');
const ROUTE = uuid('c001');
const OTHER_ROUTE = uuid('c002');
const STOP = uuid('c101');
const ANA = uuid('d001');
const BEA = uuid('d002');
const CARLOS = uuid('d003');
const now = '2026-12-01T10:00:00.000Z';
const eur = (amountMinor: number) => ({ amountMinor, currency: 'EUR' as const });
const oneToOne: Schemas['AppliedExchangeRate'] = {
  tableVersion: 'legacy-2026-11',
  from: 'EUR',
  to: 'EUR',
  rate: '1/1',
};

const member = (id: string, name: string, color: string): Schemas['Member'] => ({
  id,
  name,
  role: 'traveler',
  status: 'confirmed',
  color,
  livesIn: { kind: 'none' },
  itinerary: {
    joinStopId: null,
    leaveStopId: null,
    arrivalMode: null,
    departureMode: null,
    returnTo: '',
  },
});
const stop = (id: string, name: string, lat: number, lon: number): Schemas['Stop'] => ({
  id,
  place: {
    name,
    countryKey: null,
    countryNameEs: 'España',
    countryNameEn: 'Spain',
    point: { lat, lon },
  },
  nights: 2,
  transportFromPrev: 'train',
  connectedFromPrev: true,
  customRates: { lodging: eur(5000), food: null, leg: null },
  paint: { color: '#10b981', category: 'visited' },
  isFreeStay: false,
});
const plan: Schemas['TripPlan'] = {
  tripId: TRIP,
  version: 1,
  agendaRouteId: ROUTE,
  routes: [
    {
      id: ROUTE,
      name: 'Principal',
      createdAt: now,
      stops: [stop(STOP, 'Sevilla', 37.4, -6), stop(uuid('c102'), 'Granada', 37.2, -3.6)],
    },
    {
      id: OTHER_ROUTE,
      name: 'Alternativa',
      createdAt: now,
      stops: [stop(uuid('c103'), 'Cádiz', 36.5, -6.3)],
    },
  ],
  paintedCountries: [],
  budget: { tier: 'mid', displayCurrency: 'EUR' },
  routeStyle: {
    curveStyle: 'arc',
    dashStyle: 'solid',
    width: 2,
    curvature: 0.3,
    colorMode: 'custom',
    color: '#10b981',
    opacity: 1,
    showArrows: true,
    showRoutes: true,
  },
};
const booking = (
  id: string,
  category: Schemas['BookingCategory'],
  title: string,
  amount: number,
): Schemas['BookingItem'] => ({
  id,
  version: 1,
  category,
  direction: 'expense',
  title,
  status: 'reserved',
  cost: eur(amount),
  payer: { kind: 'member', memberId: ANA },
  participants: { mode: 'manual', memberIds: [ANA, BEA] },
  split: { kind: 'equal' },
  startDate: '2027-04-12',
  endDate: null,
  location: '',
  code: category === 'lodging' ? 'LOC-FICTICIO' : '',
  url: null,
  notes: '',
  routeStopRef: STOP,
  sourceKey: null,
  source: null,
  manuallyEdited: true,
  appliedRate: null,
  receiptName: '',
  receipt: null,
});
const payment = (id: string, recordedByMe: boolean): Schemas['Payment'] => ({
  id,
  version: 1,
  from: BEA,
  to: ANA,
  amount: eur(recordedByMe ? 1100 : 2200),
  type: 'partial',
  date: '2027-04-13',
  method: 'Efectivo',
  notes: '',
  appliedRate: oneToOne,
  receipt: null,
  receiptName: '',
  recordedByMe,
  createdAt: now,
});
const contribution = (
  id: string,
  recordedByMe: boolean,
  status: 'paid' | 'pending',
): Schemas['Contribution'] => ({
  id,
  memberId: BEA,
  amount: eur(3000),
  date: '2027-04-10',
  method: 'Efectivo',
  notes: '',
  amountEur: eur(3000),
  appliedRate: oneToOne,
  status,
  origin: 'manual',
  recordedByMe,
});
const gate: Schemas['BookingGate'] = {
  version: 1,
  routeApproved: true,
  budgetApproved: true,
  membersConfirmed: true,
  approved: true,
  checklist: [],
};

const summary = (role: Schemas['MembershipRole']): Schemas['TripSummary'] => ({
  id: TRIP,
  version: 1,
  title: 'Andalucía',
  startDate: '2027-04-12',
  endDate: '2027-04-16',
  cover: null,
  activeMembers: 3,
  myRole: role,
  updatedAt: now,
});

export type Role = Schemas['MembershipRole'];

export interface SharedApi {
  session: 'none' | 'open' | 'offline';
  /** Final del id de quien entra: otro es otra cuenta. */
  account: string;
  name: string | null;
  /** `null`: todavía no es miembro. */
  role: Role | null;
  invitation: 'valid' | 'not-valid';
  /** Vínculo por confirmar de Carla. */
  pending: boolean;
  approved: boolean;
  readonly calls: string[];
  /** Direcciones completas de todo lo pedido, para buscar el token donde no debe estar. */
  readonly urls: string[];
  readonly bodies: Record<string, unknown>;
}

export async function sharedApi(
  page: Page,
  start: Partial<SharedApi> = {},
  accountEnabled = true,
  languagesEnabled = false,
): Promise<SharedApi> {
  const api: SharedApi = {
    session: 'none',
    account: 'b001',
    name: 'Bea',
    role: 'viewer',
    invitation: 'valid',
    pending: true,
    approved: true,
    calls: [],
    urls: [],
    bodies: {},
    ...start,
  };
  page.on('request', (request) => api.urls.push(request.url()));
  // Del contexto, para ver también lo que pide el Service Worker.
  const context = page.context();
  await context.route('**/config/environment.json', (route) =>
    api.session === 'offline'
      ? route.abort()
      : route.fulfill({ json: { environment: 'production', accountEnabled, languagesEnabled } }),
  );
  await context.route(/\/api\//, (route) => answer(api, route));
  return api;
}

function people(api: SharedApi): Schemas['Membership'][] {
  const owner = api.role === 'owner';
  return [
    person('b001', 'Bea', api.role ?? 'viewer', BEA, true),
    person('b002', 'Ana', 'owner', ANA, false),
    {
      ...person('b003', 'Carla', 'viewer', null, false),
      ...(owner && api.pending
        ? { pendingLink: { memberId: CARLOS, verifiedEmail: 'carla@example.com' } }
        : {}),
    },
  ];
}
const person = (
  id: string,
  displayName: string,
  role: Role,
  memberId: string | null,
  isMe: boolean,
): Schemas['Membership'] => ({
  userId: uuid(id),
  version: 1,
  displayName,
  role,
  memberId,
  isMe,
  joinedAt: now,
});

async function answer(api: SharedApi, route: Route): Promise<void> {
  const request = route.request();
  const url = new URL(request.url());
  const path = url.pathname.replace('/api/v1', '');
  const method = request.method();
  const call = `${method} ${path.replace(`/trips/${TRIP}`, '')}`;
  api.calls.push(call);
  if (request.postData()) api.bodies[call] = request.postDataJSON();
  const problem = (status: number, code: string) =>
    route.fulfill({
      status,
      contentType: 'application/problem+json',
      body: JSON.stringify({ code }),
    });
  const list = (items: readonly unknown[]) => route.fulfill({ json: { items, nextCursor: null } });

  if (path === '/api/auth/login') {
    api.session = 'open';
    return route.fulfill({ status: 302, headers: { location: url.searchParams.get('returnTo')! } });
  }
  if (api.session === 'offline') return route.abort();
  if (api.session !== 'open') return problem(401, 'SESSION_EXPIRED');
  if (path === '/me') {
    if (method === 'PATCH') api.name = request.postDataJSON().displayName;
    return route.fulfill({
      json: {
        id: uuid(api.account),
        version: 1,
        displayName: api.name,
        email: 'bea@example.com',
        createdAt: now,
      },
    });
  }
  if (path === '/invitations/preview') {
    if (api.invitation === 'not-valid') return problem(404, 'INVITATION_NOT_VALID');
    const preview: Schemas['InvitationPreview'] = {
      tripTitle: 'Andalucía',
      invitedBy: 'Ana',
      role: 'viewer',
      expiresAt: '2027-01-01T10:00:00.000Z',
      existingTripId: null,
    };
    return route.fulfill({ json: preview });
  }
  if (path === '/invitations/accept') {
    api.role = 'viewer';
    return route.fulfill({ json: { tripId: TRIP, role: 'viewer', linkPending: true } });
  }
  if (path === '/trips') return list(api.role ? [summary(api.role)] : []);
  const { role } = api;
  const together = path === '/trip-snapshots';
  if (together && !(role && url.searchParams.get('ids')?.includes(TRIP))) return list([]);
  if (!(together || path.startsWith(`/trips/${TRIP}`)) || !role)
    return problem(404, 'RESOURCE_NOT_FOUND');
  const part = together ? '' : path.slice(`/trips/${TRIP}`.length);

  if (method !== 'GET') {
    const confirm = part.endsWith('/link-proposal/confirm');
    if (confirm) api.pending = false;
    if (confirm || part.endsWith('/role')) return route.fulfill({ json: people(api)[2] });
    if (part === '/invitations') {
      const body = request.postDataJSON();
      const created: Schemas['CreatedInvitation'] = {
        invitation: {
          id: body.id,
          version: 1,
          role: body.role,
          memberId: body.memberId,
          status: 'pending',
          createdAt: now,
          expiresAt: '2027-01-01T10:00:00.000Z',
        } as Schemas['Invitation'],
        token: TOKEN,
      };
      return route.fulfill({ status: 201, json: created });
    }
    if (part === '/leave') {
      api.role = null;
      return route.fulfill({ status: 204 });
    }
    return problem(403, 'FORBIDDEN');
  }

  const reads: Record<string, unknown> = {
    '': {
      id: TRIP,
      version: 1,
      definition: {
        title: 'Andalucía',
        startDate: '2027-04-12',
        endDate: '2027-04-16',
        membersMin: 1,
        membersMax: 4,
        baseCurrency: 'EUR',
      },
      budgetGoal: { amount: eur(100000), scope: 'group' },
      cover: null,
      fieldsConfig: {},
      members: [
        member(ANA, 'Ana', '#10b981'),
        member(BEA, 'Bea', '#0ea5e9'),
        member(CARLOS, 'Carlos', '#f59e0b'),
      ],
      origins: [
        {
          id: uuid('e001'),
          name: 'Bilbao',
          countryName: 'España',
          point: { lat: 43.2, lon: -2.9 },
          preferences: { arrivalMode: null, departureMode: null, returnTo: '' },
        },
      ],
      groups: [{ id: uuid('e101'), name: 'Pareja', types: ['couple'], memberIds: [ANA, BEA] }],
      myAccess: { role, memberId: BEA },
      createdAt: now,
      updatedAt: now,
    },
    '/plan': plan,
    '/my-state': { editingRouteId: ROUTE, source: 'agenda-fallback' },
    '/booking-gate': { ...gate, approved: api.approved },
    '/common-fund': {
      version: 1,
      closed: false,
      contributions: [
        contribution(uuid('f101'), true, 'pending'),
        contribution(uuid('f102'), false, 'paid'),
      ],
    },
    '/exchange-rates': { version: null, overrides: {} },
    '/balance': { balanceRevision: 'rev-1' },
    [`/members/${BEA}/personal-data`]: {
      memberId: BEA,
      version: 1,
      data: {
        birthDate: null,
        document: 'X0000001T',
        city: null,
        country: null,
        phone: null,
        email: null,
      },
    } satisfies Schemas['MemberPersonalData'],
  };
  const lists: Record<string, readonly unknown[]> = {
    '/booking-items': [
      booking(uuid('f001'), 'lodging', 'Hotel Sevilla', 20000),
      booking(uuid('f002'), 'food', 'Cena', 6000),
    ],
    '/payments': [payment(uuid('f201'), true), payment(uuid('f202'), false)],
    '/agenda-entries': [
      {
        id: uuid('f301'),
        version: 1,
        date: '2027-04-12',
        time: '10:00',
        type: 'activity',
        title: 'Alcázar',
        location: '',
        notes: '',
      } satisfies Schemas['AgendaEntry'],
    ],
    '/experiences': [
      {
        itemKey: `entry:${uuid('f301')}`,
        version: 1,
        done: true,
        rating: 5,
        review: 'Muy bonito',
        photo: null,
      } satisfies Schemas['Experience'],
    ],
    '/activity': [
      { id: uuid('f401'), at: now, category: 'trip', text: 'Viaje creado', actorUserId: null },
    ],
    '/memberships': people(api),
    '/invitations': [],
  };
  if (together) {
    const snapshot = snapshotOf(reads[''], (name) =>
      `/${name}` in reads ? reads[`/${name}`] : { items: lists[`/${name}`], nextCursor: null },
    );
    return route.fulfill({ json: { items: [snapshot] } });
  }
  if (part in reads) return route.fulfill({ json: reads[part] });
  if (part in lists) return list(lists[part]);
  return problem(404, 'RESOURCE_NOT_FOUND');
}

/** Lectura en bloque (TV2-024): las mismas partes que darían las lecturas sueltas. */
export const snapshotOf = (trip: unknown, part: (name: string) => unknown) => ({
  trip,
  plan: part('plan'),
  myState: part('my-state'),
  bookingGate: part('booking-gate'),
  bookingItems: part('booking-items'),
  payments: part('payments'),
  commonFund: part('common-fund'),
  exchangeRates: part('exchange-rates'),
});

/** Entra con la cuenta de Bea y espera a la lista de viajes. */
export async function signIn(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar o crear una cuenta' }).click();
  await page.getByRole('heading', { level: 1, name: 'Mis viajes' }).waitFor({ state: 'attached' });
}

export const TABS = [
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
export const writes = (api: SharedApi) => api.calls.filter((call) => !call.startsWith('GET '));

export async function openTab(page: Page, tab: string) {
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
/**
 * Pulsa o cambia todo lo que ofrece la pantalla abierta. Devuelve los formularios y confirmaciones que se
 * abrieron, salvo los permitidos.
 */
export async function tryEverything(page: Page, allowed?: RegExp): Promise<readonly string[]> {
  const opened: string[] = [];
  let steps = 0;
  while ((await nextControl(page).count()) > 0) {
    expect(++steps, 'el recorrido no termina').toBeLessThan(150);
    const control = nextControl(page);
    // En un solo paso: la cabecera compacta y el panel del mapa aparecen y tapan otros mientras se recorre.
    const label = await control.evaluate((element) => {
      element.setAttribute('data-visto', '');
      const name = element.getAttribute('aria-label') ?? element.textContent?.trim() ?? '';
      if (name === 'Salir del viaje' || name === 'Reintentar') return name;
      const typed = element as HTMLInputElement | HTMLSelectElement;
      const isTyped =
        element.tagName !== 'BUTTON' && !/checkbox|radio|file|button/.test(typed.type ?? 'button');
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
      if (!allowed?.test(text)) opened.push(`${label}: ${text.slice(0, 60)}`);
    }
    await page.keyboard.press('Escape');
    expect(page.url(), label).toContain(`/viajes/${TRIP}/`);
  }
  expect(steps).toBeGreaterThan(0);
  return opened;
}

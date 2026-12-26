import { provideTripAccess } from '@/features/access/access.providers';
import { InvitationGateway, TripAccessGateway } from '@/features/access/application/access-ports';
import { GetTripAccessQuery } from '@/features/access/application/trip-access';
import { provideReceivedInvitation } from '@/features/access/received-invitation.providers';
import { GetMemberPersonalDataQuery } from '@/features/trips/application/get-member-personal-data.query';
import { LocateTrip } from '@/features/trips/application/locate-trip.use-case';
import type { EnvironmentProviders, Provider, ProviderToken } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { AGENDA_ACCOUNT, withAgendaAccount } from '@/features/agenda/agenda-account.providers';
import { provideAgendaFeature } from '@/features/agenda/agenda.providers';
import { BookingItemRepository } from '@/features/bookings/application/booking-ports';
import { SaveBookingItem } from '@/features/bookings/application/booking.use-cases';
import { LegacyBookingPayloadReader } from '@/features/bookings/application/legacy-booking-payload-reader';
import {
  BOOKINGS_ACCOUNT,
  withBookingsAccount,
} from '@/features/bookings/bookings-account.providers';
import { provideBookingsFeature } from '@/features/bookings/bookings.providers';
import { providePendingTripPayloads } from '@/features/data-portability/pending-payload.providers';
import { SetTripExchangeRates } from '@/features/finance/application/exchange-rate.use-cases';
import { ExpenseRecorder } from '@/features/finance/application/expense-recorder';
import { PaymentRepository } from '@/features/finance/application/finance-ports';
import { GetFundOverviewQuery } from '@/features/finance/application/fund.use-cases';
import { GetTripBalanceQuery } from '@/features/finance/application/get-trip-balance.query';
import { RegisterPayment } from '@/features/finance/application/payment.use-cases';
import { GetFinanceSummariesQuery } from '@/features/finance/application/trip-finance.contracts';
import { FINANCE_ACCOUNT, withFinanceAccount } from '@/features/finance/finance-account.providers';
import { provideFinanceFeature } from '@/features/finance/finance.providers';
import { AddRouteStop } from '@/features/planning/application/route-stop.use-cases';
import { TripPlanRepository } from '@/features/planning/application/trip-plan-repository';
import {
  PLANNING_ACCOUNT,
  withPlanningAccount,
} from '@/features/planning/planning-account.providers';
import { providePlanningFeature } from '@/features/planning/planning.providers';
import { provideProfileFeature } from '@/features/profile/profile.providers';
import { CreateTrip } from '@/features/trips/application/create-trip.use-case';
import { ListTripsQuery } from '@/features/trips/application/list-trips.query';
import { AddMember, UpdateMember } from '@/features/trips/application/member.use-cases';
import { SetTripCover } from '@/features/trips/application/set-trip-cover.use-case';
import { TripRepository } from '@/features/trips/application/trip-repository';
import { UpdateTripDefinition } from '@/features/trips/application/update-trip-definition.use-case';
import { TRIPS_ACCOUNT, withTripsAccount } from '@/features/trips/trips-account.providers';
import { provideTripsFeature } from '@/features/trips/trips.providers';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { provideAccountApi } from '@/shared/infrastructure/http/account-api.providers';
import type { FeatureAccount } from '@/shared/infrastructure/http/account-routing';
import { TravelerApi } from '@/shared/infrastructure/http/traveler-api';
import type { ProviderDecorator } from '@/shared/infrastructure/provider-decorator';
import { provideSharedInfrastructure } from '@/shared/infrastructure/shared-infrastructure.providers';
import {
  AccountTrips,
  NoAccountTrips,
  type AccountProblem,
} from '@/shared/kernel/application/account-trips';
import { TripAccesses } from '@/shared/kernel/application/trip-accesses';
import type { BookingItemId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { LocalDate } from '@/shared/kernel/domain/time';

/** Adaptadores de la cuenta (TV2-011) con toda la app compuesta e IndexedDB en memoria. */
const T = 'cuenta-1' as TripId;
const ANA = 'ana' as MemberId;
const BEA = 'bea' as MemberId;

const none = { joinStopId: null, leaveStopId: null, arrivalMode: null, departureMode: null };
const member = (id: string, name: string) => ({
  id,
  name,
  role: 'traveler',
  status: 'confirmed',
  color: '#10b981',
  livesIn: { kind: 'none' },
  itinerary: { ...none, returnTo: '' },
});
const trip = (version: number, title = 'De la cuenta') => ({
  id: T,
  version,
  definition: {
    title,
    startDate: null,
    endDate: null,
    membersMin: 1,
    membersMax: 4,
    baseCurrency: 'EUR',
  },
  budgetGoal: null,
  cover: null,
  fieldsConfig: {},
  members: [member(ANA, 'Ana'), member(BEA, 'Bea')],
  origins: [],
  groups: [],
  myAccess: { role: 'owner', memberId: ANA },
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
});
const page = { items: [], nextCursor: null };
const routeId = 'ruta';
const READS: Record<string, unknown> = {
  '/trips': { items: [{ id: T, version: 1, myRole: 'owner' }], nextCursor: null },
  [`/trips/${T}`]: trip(1),
  [`/trips/${T}/plan`]: {
    tripId: T,
    version: 1,
    agendaRouteId: routeId,
    routes: [{ id: routeId, name: 'Ruta', createdAt: '2026-12-01T10:00:00.000Z', stops: [] }],
    paintedCountries: [],
    budget: { tier: 'mid', displayCurrency: 'EUR' },
    routeStyle: {},
  },
  [`/trips/${T}/my-state`]: { editingRouteId: routeId, source: 'agenda-fallback' },
  [`/trips/${T}/booking-gate`]: { version: 1, checklist: [] },
  [`/trips/${T}/booking-items`]: page,
  [`/trips/${T}/payments`]: page,
  [`/trips/${T}/common-fund`]: { version: null, closed: false, contributions: [] },
  [`/trips/${T}/exchange-rates`]: { version: null, overrides: {} },
  [`/trips/${T}/balance`]: { balanceRevision: 'rev-1' },
};
/** Lo mismo que darían las lecturas sueltas (TV2-024). */
READS['/trip-snapshots'] = {
  items: [
    {
      trip: READS[`/trips/${T}`],
      plan: READS[`/trips/${T}/plan`],
      myState: READS[`/trips/${T}/my-state`],
      bookingGate: READS[`/trips/${T}/booking-gate`],
      bookingItems: page,
      payments: page,
      commonFund: READS[`/trips/${T}/common-fund`],
      exchangeRates: READS[`/trips/${T}/exchange-rates`],
    },
  ],
};

interface Sent {
  readonly method: string;
  readonly path: string;
  readonly headers: Record<string, string>;
  readonly body: Record<string, unknown> | null;
}
type Handler = (request: Sent) => Response;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const noNetwork: Handler = () => {
  throw new TypeError('Failed to fetch');
};

class OneAccount extends AccountTrips {
  readonly problems: AccountProblem[] = [];
  private ids: readonly string[] = [T];
  signedIn = () => true;
  has = (id: string) => this.ids.includes(id);
  listed = (ids: readonly string[]) => void (this.ids = ids);
  failed = (problem: AccountProblem) => void this.problems.push(problem);
}

let sequence = 0;

function setup(accounts: AccountTrips = new OneAccount()) {
  const sent: Sent[] = [];
  const answers = new Map<string, Handler>();
  const fetchFn: typeof fetch = async (url, init = {}) => {
    const request: Sent = {
      method: init.method ?? 'GET',
      path: String(url).replace('/api/v1', '').split('?')[0],
      headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(init.body as string) : null,
    };
    sent.push(request);
    const answer = answers.get(`${request.method} ${request.path}`);
    if (answer) return answer(request);
    if (request.method === 'GET' && request.path in READS) return json(READS[request.path]);
    throw new Error(`Petición no prevista: ${request.method} ${request.path}`);
  };
  const db = new TravelerDb(`cuenta-${++sequence}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  TestBed.configureTestingModule({
    providers: [
      provideSharedInfrastructure(),
      { provide: TravelerDb, useValue: db },
      provideProfileFeature(),
      provideTripsFeature(withTripsAccount),
      providePlanningFeature(withPlanningAccount),
      provideBookingsFeature(withBookingsAccount),
      provideAgendaFeature(withAgendaAccount),
      provideFinanceFeature(withFinanceAccount),
      providePendingTripPayloads(),
      provideTripAccess(),
      provideReceivedInvitation(),
      provideAccountApi(),
      { provide: TravelerApi, useValue: new TravelerApi(fetchFn) },
      { provide: AccountTrips, useValue: accounts },
    ],
  });
  const writes = () => sent.filter((request) => request.method !== 'GET');
  return { sent, writes, answers, get: <X>(token: ProviderToken<X>) => TestBed.inject(token) };
}

const definition = {
  title: 'Local',
  startDate: null,
  endDate: null,
  membersMin: 1,
  membersMax: 4,
  baseCurrency: 'EUR' as const,
};
const sevilla = {
  place: {
    name: 'Sevilla',
    countryKey: null,
    countryNameEs: 'España',
    countryNameEn: 'Spain',
    point: { lat: 37.4, lon: -6 },
  },
  paint: { color: '#10b981', category: 'visited' as const },
  autoPaintCountry: null,
};

/** Todo lo que se provee sin ruta: lecturas sobre repositorios ya enrutados, piezas y tareas locales. */
const WITHOUT_ROUTE: Record<string, readonly string[]> = {
  trips: [
    'CurrentTravelerReader',
    'TripDependents',
    'LegacyPayloadCopier',
    'MemberReferences',
    'RouteStopsReader',
    'TripCitySearch',
    'TripEditor',
    'ListTripSummariesQuery',
    'GetTripQuery',
    'GetTripCoverQuery',
  ],
  planning: [
    'SetBudgetGoal', // Pasa por UpdateTripDefinition.
    'ClearSummaryActivity', // Pasa por ClearTripActivity.
    'GeocodingCache',
    'NominatimFeatureGate',
    'PlanTripReader',
    'Geocoder',
    'TravelRateCatalog',
    'AgendaRouteWork',
    'HasAgendaRouteWorkQuery',
    'GetSummaryActivityQuery',
    'GetTripReadinessQuery',
    'GetBudgetContextQuery',
    'PlanEditor',
    'SearchPlacesQuery',
    'GetTripPlanQuery',
    'GetAgendaStopsQuery',
    'GetAgendaRoutePlanQuery',
    'GetPlanSummariesQuery',
  ],
  bookings: [
    'RouteApprovalCommands', // Pasa por SetGateCheck y ApproveBookingGate.
    'BookingRouteReader',
    'BookingTripReader',
    'GetTripPresenceQuery',
    'BookingsWorkspace',
    'GetBookingsOverviewQuery',
    'GetBookingReceipt',
    'GetBookingSummariesQuery',
    'ListScheduleBookingItemsQuery',
    'ListTripExpensesQuery',
    'HasMemberBookingsQuery',
    'RouteApprovalReader',
    'ExportTripBookings',
    'RestoreTripBookings',
  ],
  agenda: [
    'AgendaMigrationLog',
    'ExportTripAgenda',
    'RestoreTripAgenda',
    'AgendaTripReader',
    'AgendaRouteReader',
    'BookingItemsReader',
    'GetAgendaSummariesQuery',
    'GetTripAgendaQuery',
    'GetExperiencePhoto',
  ],
  finance: [
    'ExpenseRecorder', // Pasa por CreateBookingExpense.
    'ExpenseSource',
    'BalanceRouteSummaryReader',
    'FinanceTripReader',
    'PaymentsMigrationLog',
    'ExchangeRateProvider',
    'PaymentsWorkspace',
    'GetPaymentReceipt',
    'FundTripReader',
    'FundWorkspace',
    'FundSpending',
    'GetTripGroupsQuery',
    'FundBalanceQuery',
    'FundBalanceSource',
    'FundMemberReferences',
    'HasMemberFinanceReferencesQuery',
    'ExportTripFinance',
    'RestoreTripFinance',
  ],
};

describe('Adaptadores de la cuenta (TV2-011)', () => {
  it.each<[string, (decorate: ProviderDecorator) => EnvironmentProviders, FeatureAccount]>([
    ['trips', provideTripsFeature, TRIPS_ACCOUNT],
    ['planning', providePlanningFeature, PLANNING_ACCOUNT],
    ['bookings', provideBookingsFeature, BOOKINGS_ACCOUNT],
    ['agenda', provideAgendaFeature, AGENDA_ACCOUNT],
    ['finance', provideFinanceFeature, FINANCE_ACCOUNT],
  ])('%s: cada pieza nueva tiene que decidir qué hace con la cuenta', (name, provide, account) => {
    const provided: string[] = [];
    const nameOf = (token: unknown) => (token as { name: string }).name;
    provide((providers) => {
      for (const p of providers as readonly (Provider & { provide?: unknown })[]) {
        if (p.provide) provided.push(nameOf(p.provide));
      }
      return [];
    });
    const decided = [
      ...account.routes.map((r) => nameOf(r.token)),
      ...(account.unrouted ?? []).map(nameOf),
      ...WITHOUT_ROUTE[name],
    ];
    expect([...provided].sort()).toEqual(decided.sort());
  });

  it('sin cuenta todo sigue en el dispositivo y no sale ninguna petición', async () => {
    const { get, sent } = setup(new NoAccountTrips());
    const created = await get(CreateTrip).execute(definition);
    if (!created.ok) throw new Error('No se creó');
    const tripId = created.value.id;
    const add = async (name: string) => {
      const added = await get(AddMember).execute({ tripId, member: { name } });
      if (!added.ok) throw new Error(added.error.code);
      return added.value.memberId;
    };
    const [from, to] = [await add('Uno'), await add('Dos')];
    expect((await get(AddRouteStop).execute({ tripId, ...sevilla })).ok).toBe(true);
    const eur = { amountMinor: 1000, currency: 'EUR' as const };
    const expense = await get(ExpenseRecorder).record({
      tripId,
      category: 'food',
      title: 'Cena',
      amount: eur,
      payer: { kind: 'member', memberId: to },
      participantIds: [from, to],
      date: null,
      notes: '',
      receipt: null,
    });
    expect(expense.ok).toBe(true);
    expect((await get(GetTripBalanceQuery).execute(tripId))?.settlement.pending.amountMinor).toBe(
      500,
    );
    const payment = { from, to, amount: eur, type: 'full', method: 'Efectivo', notes: '' } as const;
    const date = '2027-04-12' as LocalDate;
    const paid = await get(RegisterPayment).execute({
      tripId,
      payment: { ...payment, date },
      receipt: null,
    });
    expect(paid.ok).toBe(true);
    expect(await get(TripRepository).list()).toHaveLength(1);
    expect(await get(TripPlanRepository).getMany([tripId])).toHaveLength(1);
    expect(sent).toEqual([]);
  });

  it('la lista reúne los dos sitios; el respaldo solo ve el dispositivo', async () => {
    const { get } = setup();
    await get(CreateTrip).execute(definition);
    const titles = (await get(TripRepository).list()).map((t) => t.definition.title);
    expect(titles).toEqual(['Local', 'De la cuenta']);
    expect(await get(ListTripsQuery).execute()).toHaveLength(1);
    expect(await get(TripPlanRepository).getMany([T])).toHaveLength(1);
  });

  it('si la cuenta no responde, los viajes del dispositivo siguen ahí y se avisa', async () => {
    const accounts = new OneAccount();
    const { get, answers } = setup(accounts);
    await get(CreateTrip).execute(definition);
    answers.set('GET /trips', noNetwork);
    expect((await get(TripRepository).list()).map((t) => t.definition.title)).toEqual(['Local']);
    expect(accounts.problems).toEqual(['offline']);
  });

  it('un viaje nuevo va a donde diga la persona', async () => {
    const accounts = new OneAccount();
    const { get, writes, answers } = setup(accounts);
    answers.set('POST /trips', ({ body }) =>
      json({ ...trip(1, 'Nuevo'), id: (body as { id: string }).id }, 201),
    );
    const local = await get(CreateTrip).execute(definition);
    expect(writes()).toEqual([]);
    const remote = await get(CreateTrip).execute({ ...definition, title: 'Nuevo' }, 'account');
    expect(writes()).toHaveLength(1);
    expect(local.ok && accounts.has(local.value.id)).toBe(false);
    expect(remote.ok && accounts.has(remote.value.id)).toBe(true);
    expect(await get(ListTripsQuery).execute()).toHaveLength(1);
  });

  it('un viaje abierto por su dirección se busca en la cuenta solo si no está aquí', async () => {
    const accounts = new OneAccount();
    accounts.listed([]);
    const { get, sent, answers } = setup(accounts);
    const local = await get(CreateTrip).execute(definition);
    if (!local.ok) throw new Error('No se creó');
    await get(LocateTrip).execute(local.value.id);
    expect(sent).toEqual([]);
    await get(LocateTrip).execute(T);
    expect(accounts.has(T)).toBe(true);
    const other = '00000000-0000-4000-8000-00000000ffff' as typeof T;
    answers.set(`GET /trips/${other}`, () => json({ code: 'RESOURCE_NOT_FOUND' }, 404));
    await get(LocateTrip).execute(other);
    expect(accounts.has(other)).toBe(false);
  });

  describe('viaje', () => {
    const change = { ...definition, title: 'Otro título' };

    it('guarda con la versión que se estaba editando y no toca el dispositivo', async () => {
      const { get, writes, answers } = setup();
      answers.set(`PUT /trips/${T}/definition`, () =>
        json({ trip: trip(2, 'Otro título'), goalConversion: null }),
      );
      const result = await get(UpdateTripDefinition).execute({
        tripId: T,
        expectedVersion: 1,
        definition: change,
      });
      expect(result).toMatchObject({ ok: true, value: { trip: { meta: { version: 2 } } } });
      expect(writes()).toHaveLength(1);
      expect(writes()[0].headers['If-Match']).toBe('"1"');
      expect(await get(ListTripsQuery).execute()).toEqual([]);
    });

    it('un conflicto se dice igual que en el dispositivo y no se repite solo', async () => {
      const { get, writes, answers } = setup();
      answers.set(`PUT /trips/${T}/definition`, () => json({ code: 'VERSION_CONFLICT' }, 409));
      const input = { tripId: T, expectedVersion: 1, definition: change };
      const result = await get(UpdateTripDefinition).execute(input);
      expect(result).toMatchObject({ ok: false, error: { code: 'TRIP_CHANGED_ELSEWHERE' } });
      expect(writes()).toHaveLength(1);
    });

    it('sin conexión falla y lo dice', async () => {
      const { get, answers } = setup();
      answers.set(`PUT /trips/${T}/definition`, noNetwork);
      const input = { tripId: T, expectedVersion: 1, definition: change };
      expect(await get(UpdateTripDefinition).execute(input)).toMatchObject({
        ok: false,
        error: { code: 'ACCOUNT_OFFLINE' },
      });
    });

    it('guardar un viaje de la cuenta en el dispositivo es un error', async () => {
      const { get } = setup();
      const remote = await get(TripRepository).get(T);
      await expect(get(TripRepository).save(remote!)).rejects.toThrow('no llega a la cuenta');
    });

    it('lo que la API no ofrece todavía falla con su propio error', async () => {
      const { get, sent } = setup();
      const cover = await get(SetTripCover).execute({ tripId: T, cover: null } as never);
      expect(cover).toMatchObject({ ok: false, error: { code: 'ACCOUNT_FEATURE_UNAVAILABLE' } });
      expect(sent).toEqual([]);
    });
  });

  describe('datos personales', () => {
    const url = `/trips/${T}/members/${BEA}/personal-data`;
    const empty = {
      birthDate: null,
      document: null,
      city: null,
      country: null,
      phone: null,
      email: null,
    };

    it('se leen al abrir la ficha, y distingue no poder verlos de no poder leerlos', async () => {
      const { get, answers } = setup();
      const read = () => get(GetMemberPersonalDataQuery).execute(T, BEA);
      answers.set(`GET ${url}`, () => json({ code: 'PERMISSION_DENIED' }, 403));
      expect(await read()).toEqual({ kind: 'hidden' });
      answers.set(`GET ${url}`, noNetwork);
      expect(await read()).toEqual({ kind: 'failed' });
      const data = { ...empty, document: 'X0000001T' };
      answers.set(`GET ${url}`, () => json({ memberId: BEA, version: 3, data }));
      expect(await read()).toMatchObject({ kind: 'read', data: { document: 'X0000001T' } });
    });

    it('una ficha que no los leyó no los borra', async () => {
      const { get, sent } = setup();
      const member = { name: 'Bea', personalData: {} };
      const result = await get(UpdateMember).execute({ tripId: T, memberId: BEA, member });
      expect(result.ok).toBe(true);
      expect(sent.filter((request) => request.path === url)).toEqual([]);
    });

    it('lo que escribe se suma a lo que ya había', async () => {
      const { get, writes, answers } = setup();
      const stored = { memberId: BEA, version: 3, data: { ...empty, document: 'X0000001T' } };
      answers.set(`GET ${url}`, () => json(stored));
      answers.set(`PUT ${url}`, (request) =>
        json({ memberId: BEA, version: 4, data: request.body }),
      );
      const member = { name: 'Bea', personalData: { city: 'Lima' } };
      await get(UpdateMember).execute({ tripId: T, memberId: BEA, member });
      expect(writes()).toMatchObject([
        { path: url, body: { ...empty, document: 'X0000001T', city: 'Lima' } },
      ]);
      expect(writes()[0].headers['If-Match']).toBe('"3"');
    });
  });

  describe('pagos', () => {
    const payment = {
      from: BEA,
      to: ANA,
      amount: { amountMinor: 500, currency: 'EUR' as const },
      type: 'full' as const,
      date: '2027-04-12' as LocalDate,
      method: 'Efectivo',
      notes: '',
    };
    const command = { tripId: T, payment, receipt: null };
    const url = `POST /trips/${T}/payments`;
    const saved: Handler = ({ body }) =>
      json(
        {
          ...body,
          version: 1,
          appliedRate: { tableVersion: 'x', from: 'EUR', to: 'EUR', rate: '1/1' },
          receipt: null,
          receiptName: '',
          createdAt: '2026-12-01T10:00:00.000Z',
        },
        201,
      );

    it('sin haber visto el balance no se paga, y el resumen del inicio no cuenta', async () => {
      const { get, writes } = setup();
      await get(GetFinanceSummariesQuery).execute([T]);
      expect(await get(RegisterPayment).execute(command)).toMatchObject({
        ok: false,
        error: { code: 'ACCOUNT_BALANCE_NOT_SEEN' },
      });
      expect(writes()).toEqual([]);
    });

    it('envía la revisión que se vio, aunque el balance haya cambiado después', async () => {
      const { get, writes, answers } = setup();
      await get(GetTripBalanceQuery).execute(T);
      answers.set(`GET /trips/${T}/balance`, () => json({ balanceRevision: 'rev-2' }));
      answers.set(url, () => json({ code: 'BALANCE_CHANGED' }, 409));
      expect(await get(RegisterPayment).execute(command)).toMatchObject({
        ok: false,
        error: { code: 'FINANCE_CONFLICT' },
      });
      expect(writes()).toMatchObject([{ body: { balanceRevision: 'rev-1' } }]);
    });

    it('una lectura que ya estaba en marcha no se da por revisada', async () => {
      const { get, sent, answers } = setup();
      const before = get(PaymentRepository).listByTrip(T);
      answers.set(`GET /trips/${T}/payments`, () => json(page));
      await Promise.all([before, get(GetTripBalanceQuery).execute(T)]);
      const paths = sent.map((request) => request.path);
      const revision = paths.indexOf(`/trips/${T}/balance`);
      for (const data of ['payments', 'booking-items', 'common-fund', 'exchange-rates']) {
        expect(paths.lastIndexOf(`/trips/${T}/${data}`)).toBeGreaterThan(revision);
      }
    });

    it('si algo cambia mientras se carga, el pago lleva la revisión anterior', async () => {
      const { get, writes, answers } = setup();
      answers.set(`GET /trips/${T}/payments`, () => {
        answers.set(`GET /trips/${T}/balance`, () => json({ balanceRevision: 'rev-2' }));
        return json(page);
      });
      await get(GetTripBalanceQuery).execute(T);
      answers.set(url, () => json({ code: 'BALANCE_CHANGED' }, 409));
      await get(RegisterPayment).execute(command);
      expect(writes()).toMatchObject([{ body: { balanceRevision: 'rev-1' } }]);
    });

    it('ver solo el fondo no cuenta como haber revisado los saldos', async () => {
      const { get } = setup();
      await get(GetFundOverviewQuery).execute(T);
      expect(await get(RegisterPayment).execute(command)).toMatchObject({
        error: { code: 'ACCOUNT_BALANCE_NOT_SEEN' },
      });
    });

    it('repetir un pago sin respuesta envía el mismo, aunque se recargue el balance', async () => {
      const { get, writes, answers } = setup();
      await get(GetTripBalanceQuery).execute(T);
      answers.set(url, noNetwork);
      expect((await get(RegisterPayment).execute(command)).ok).toBe(false);
      answers.set(`GET /trips/${T}/balance`, () => json({ balanceRevision: 'rev-2' }));
      await get(GetTripBalanceQuery).execute(T);
      answers.set(url, saved);
      expect((await get(RegisterPayment).execute(command)).ok).toBe(true);
      const sent = writes().map((r) => r.headers['Idempotency-Key'] + JSON.stringify(r.body));
      expect(sent).toHaveLength(3);
      expect(new Set(sent).size).toBe(1);
      expect(await get(PaymentRepository).listByTrip('otro' as TripId)).toEqual([]);
    });
  });

  describe('reservas y gastos', () => {
    const item = {
      category: 'food' as const,
      status: 'paid' as const,
      title: 'Cena',
      cost: { amountMinor: 10_000, currency: 'EUR' as const },
      payer: { kind: 'member' as const, memberId: ANA },
      participants: { mode: 'manual' as const, ids: [ANA, BEA] },
      startDate: null,
      endDate: null,
      location: '',
      code: '',
      url: '',
      notes: '',
    };
    const stored = (version: number, amountMinor: number) => ({
      ...item,
      id: 'gasto',
      version,
      direction: 'expense',
      cost: { amountMinor, currency: 'EUR' },
      participants: { mode: 'manual', memberIds: [ANA, BEA] },
      split: { kind: 'equal' },
      source: null,
      url: null,
      routeStopRef: null,
      sourceKey: null,
      manuallyEdited: true,
      appliedRate: null,
      receipt: null,
      receiptName: '',
      createdAt: '2026-12-01T10:00:00.000Z',
    });

    it('guarda sobre lo que tenía el formulario, aunque la app ya haya leído otra versión', async () => {
      const { get, writes, answers } = setup();
      const list = json({ items: [stored(2, 12_000)], nextCursor: null });
      answers.set(`GET /trips/${T}/booking-items`, () => list);
      await get(BookingItemRepository).listByTrip(T);
      answers.set(`PUT /trips/${T}/booking-items/gasto`, () => json(stored(3, 10_000)));
      const input = { tripId: T, itemId: 'gasto' as BookingItemId, item };
      const old = await get(SaveBookingItem).execute({ ...input, expectedVersion: 1 });
      expect(old).toMatchObject({ ok: false, error: { code: 'BOOKINGS_CHANGED_ELSEWHERE' } });
      expect(writes()).toEqual([]);
      await get(SaveBookingItem).execute({ ...input, expectedVersion: 2 });
      expect(writes()[0].headers['If-Match']).toBe('"2"');
    });

    it('un gasto sin respuesta y luego limitado se repite con la misma clave', async () => {
      const { get, writes, answers } = setup();
      let calls = 0;
      answers.set(`POST /trips/${T}/booking-items`, (request) => {
        if (++calls === 1) return noNetwork(request);
        if (calls === 2) return json({ code: 'RATE_LIMITED' }, 429);
        return json(stored(1, 10_000), 201);
      });
      const save = () => get(SaveBookingItem).execute({ tripId: T, itemId: null, item });
      expect((await save()).ok).toBe(false);
      expect((await save()).ok).toBe(true);
      expect(new Set(writes().map((r) => r.headers['Idempotency-Key'])).size).toBe(1);
    });
  });

  it('las tasas se guardan sobre las que tenía el formulario', async () => {
    const { get, writes, answers } = setup();
    const url = `/trips/${T}/exchange-rates`;
    answers.set(`GET ${url}`, () => json({ version: 2, overrides: { USD: '12/10' } }));
    answers.set(`PUT ${url}`, () => json({ version: 3, overrides: { USD: '13/10' } }));
    const save = (seenTable: string) =>
      get(SetTripExchangeRates).execute({ tripId: T, rates: { USD: '1.3' }, seenTable });
    expect(await save('trip-1')).toMatchObject({ ok: false, error: { code: 'FINANCE_CONFLICT' } });
    expect(writes()).toEqual([]);
    expect((await save('trip-2')).ok).toBe(true);
    expect(writes()[0].headers['If-Match']).toBe('"2"');
  });

  describe('accesos e invitaciones (TV2-021)', () => {
    const LUIS = {
      userId: 'luis',
      version: 3,
      displayName: 'Luis',
      role: 'viewer',
      memberId: null,
      pendingLink: { memberId: BEA, verifiedEmail: 'luis@example.com' },
      isMe: false,
      joinedAt: '2026-12-01T10:00:00.000Z',
    };
    const me = (role: string) => ({
      ...LUIS,
      userId: 'yo',
      role,
      memberId: ANA,
      pendingLink: undefined,
      isMe: true,
    });
    const list = (...items: unknown[]) => json({ items, nextCursor: null });

    it('la lista se pide siempre, y una ficha propuesta ya no está libre', async () => {
      const { get, sent, answers } = setup();
      answers.set(`GET /trips/${T}/memberships`, () => list(me('owner'), LUIS));
      answers.set(`GET /trips/${T}/invitations`, () =>
        list({ id: 'i', status: 'pending' }, { id: 'j', status: 'revoked' }),
      );
      const view = await get(GetTripAccessQuery).execute(T, true);
      expect(view?.people.map((p) => p.role)).toEqual(['owner', 'viewer']);
      expect(view?.invitations.map((i) => i.id)).toEqual(['i']);
      expect(view?.freeMembers).toEqual([]);
      await get(GetTripAccessQuery).execute(T, false);
      const asked = (part: string) => sent.filter((r) => r.path.endsWith(part)).length;
      expect([asked('/memberships'), asked('/invitations')]).toEqual([2, 1]);
    });

    it('confirma la ficha que se estaba viendo, y si cambió lo dice', async () => {
      const { get, writes, answers } = setup();
      answers.set(`GET /trips/${T}/memberships`, () => list(me('owner'), LUIS));
      const [, luis] = await get(TripAccessGateway).people(T);
      answers.set(`POST /trips/${T}/memberships/luis/link-proposal/confirm`, () =>
        json({ code: 'MEMBER_LINK_CHANGED' }, 409),
      );
      expect(await get(TripAccessGateway).answerLink(T, luis, BEA, 'confirm')).toMatchObject({
        ok: false,
        error: { code: 'ACCESS_LINK_CHANGED' },
      });
      expect(writes()).toMatchObject([{ body: { memberId: BEA }, headers: { 'If-Match': '"3"' } }]);
    });

    it('el rol propio se actualiza al leer los accesos y al cambiarlo', async () => {
      const { get, answers } = setup();
      answers.set(`GET /trips/${T}/memberships`, () => list(me('owner')));
      const [mine] = await get(TripAccessGateway).people(T);
      expect(get(TripAccesses).of(T)?.role).toBe('owner');
      answers.set(`PUT /trips/${T}/memberships/yo/role`, () => json(me('editor')));
      await get(TripAccessGateway).changeRole(T, mine, 'editor');
      expect(get(TripAccesses).of(T)?.role).toBe('editor');
      answers.set(`POST /trips/${T}/leave`, () => json({ code: 'LAST_OWNER_REQUIRED' }, 409));
      expect(await get(TripAccessGateway).leave(T)).toMatchObject({
        error: { code: 'ACCESS_LAST_OWNER' },
      });
    });

    it('un rol nuevo no lo deshace una lectura del viaje de hace un momento', async () => {
      const { get, answers } = setup();
      await get(TripRepository).get(T);
      expect(get(TripAccesses).of(T)?.role).toBe('owner');
      answers.set(`GET /trips/${T}/memberships`, () => list(me('viewer')));
      answers.set(`GET /trips/${T}`, () =>
        json({ ...trip(1), myAccess: { role: 'viewer', memberId: ANA } }),
      );
      await get(TripAccessGateway).people(T);
      await get(TripRepository).get(T);
      expect(get(TripAccesses).of(T)?.role).toBe('viewer');
    });

    it('sin red, repetir una invitación usa la misma; si su enlace se perdió, lo dice', async () => {
      const { get, writes, answers } = setup();
      const url = `POST /trips/${T}/invitations`;
      answers.set(url, noNetwork);
      expect((await get(TripAccessGateway).invite(T, 'viewer', null)).ok).toBe(false);
      answers.set(url, () => json({ invitation: {}, token: null }, 201));
      expect(await get(TripAccessGateway).invite(T, 'viewer', null)).toEqual({
        ok: true,
        value: null,
      });
      expect(new Set(writes().map((r) => r.headers['Idempotency-Key'])).size).toBe(1);
      answers.set(url, () => json({ code: 'IDEMPOTENT_RESULT_GONE' }, 409));
      expect(await get(TripAccessGateway).invite(T, 'editor', null)).toMatchObject({
        error: { code: 'ACCESS_LINK_LOST' },
      });
    });

    it('al aceptar, el viaje pasa a ser de la cuenta con su rol; el token va en el cuerpo', async () => {
      const accounts = new OneAccount();
      accounts.listed([]);
      const { get, writes, answers } = setup(accounts);
      answers.set('POST /invitations/accept', () =>
        json({ tripId: T, role: 'viewer', linkPending: false }),
      );
      expect((await get(InvitationGateway).accept('ficticio')).ok).toBe(true);
      expect(accounts.has(T)).toBe(true);
      expect(get(TripAccesses).of(T)?.role).toBe('viewer');
      expect(writes()).toMatchObject([
        { path: '/invitations/accept', body: { token: 'ficticio' } },
      ]);
    });
  });

  it('los datos antiguos sin migrar de un viaje subido no se vuelven a sumar', async () => {
    const { get } = setup();
    expect(await get(LegacyBookingPayloadReader).read(T)).toBeNull();
  });
});

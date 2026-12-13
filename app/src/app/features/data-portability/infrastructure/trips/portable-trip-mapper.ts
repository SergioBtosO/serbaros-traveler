import type { Trip } from '@/features/trips/public-api';
import { countryKeyFromAtlasName, type TripPlan } from '@/features/planning/public-api';
import type { Currency } from '@/shared/kernel/domain/currency';
import { geoPoint } from '@/shared/kernel/domain/geo-point';
import { isUuid } from '@/shared/kernel/domain/id';
import {
  parseLegacyId,
  type GroupId,
  type LegacyId,
  type MemberId,
  type OriginId,
  type RouteId,
  type StopId,
  type TravelerProfileId,
  type TripId,
} from '@/shared/kernel/domain/ids';
import { moneyFromDecimal, toDecimal, type Money } from '@/shared/kernel/domain/money';
import { cleanText, normalizeForComparison } from '@/shared/kernel/domain/text';
import { parseInstant, parseLocalDate, type Instant } from '@/shared/kernel/domain/time';
import { isTransportMode, type TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { ImportWarning } from '../../domain/import-plan';
import {
  mergePendingPayload,
  splitPendingPayload,
  type PendingTripPayload,
} from '../../domain/pending-trip-payload';
import {
  isUnsafeKey,
  LIVES_AT_DESTINATION,
  PERSONAL_DATA_FIELDS,
  type LegacyTrace,
  type PortableCountry,
  type PortableOrigin,
  type PortableRoute,
  type PortableStop,
  type PortableSubgroup,
  type PortableTraveler,
  type PortableTrip,
} from '../../domain/portable-trip';

/**
 * ACL modelo portable ↔ agregados `Trip` (trips) y `TripPlan` (planning) (ADR-005, domain-model §7).
 *
 * `toDomain` **ajusta** a las invariantes de V1 y avisa de cada ajuste: importes a céntimos con
 * half-even (ADR-018), `joinCity`/`leaveCity` por nombre → `StopId` de la ruta de agenda (C11), roles,
 * colores y enumerados. Lo que V1 aún no modela va al payload pendiente (B1). `fromDomain` hace el
 * camino inverso; `fromDomain(toDomain(t))` es la forma «conformada» que se escribe y se verifica.
 */

type Member = Trip['members'][number];
type Origin = Trip['origins'][number];
type Group = Trip['groups'][number];
type Route = TripPlan['routes'][number];
type Stop = Route['stops'][number];
type PaintedCountry = TripPlan['paintedCountries'][keyof TripPlan['paintedCountries']];
type CountryKey = keyof TripPlan['paintedCountries'];
type MemberRole = Member['role'];
type GroupType = Group['types'][number];

const ROLE_FROM_LEGACY: Readonly<Record<string, MemberRole>> = {
  Organizador: 'organizer',
  Viajero: 'traveler',
  Pareja: 'partner',
  Invitado: 'guest',
};
const ROLE_TO_LEGACY: Readonly<Record<MemberRole, string>> = {
  organizer: 'Organizador',
  traveler: 'Viajero',
  partner: 'Pareja',
  guest: 'Invitado',
};
const GROUP_TYPE_TO_LEGACY: Readonly<Record<GroupType, string>> = {
  couple: 'Pareja',
  family: 'Familia',
  room: 'Habitación',
  friends: 'Amigos',
  group: 'Grupo',
};
const PALETTE = [
  '#22d3ee',
  '#fbbf24',
  '#10b981',
  '#f43f5e',
  '#84cc16',
  '#38bdf8',
  '#fb923c',
  '#ec4899',
];
const CATEGORY_COLOR: Readonly<Record<string, string>> = {
  visited: '#10b981',
  wishlist: '#f59e0b',
  favorite: '#f43f5e',
  lived: '#0ea5e9',
  custom: '#ec4899',
};
const COUNTRY_CATEGORIES = ['visited', 'wishlist', 'favorite', 'lived', 'custom'] as const;
const BUDGET_TIERS = ['budget', 'mid', 'comfort'] as const;
const CURVE_STYLES = ['arc', 'geodesic', 'straight'] as const;
const DASH_STYLES = ['animated', 'dashed', 'dotted', 'solid'] as const;
const COLOR_MODES = ['custom', 'transport', 'target'] as const;
const DOMAIN_DESTINATION = 'destination';
const MEMBERS_LIMIT = 99;
const ROUTE_NAME_MAX = 40;
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

const oneOf = <T extends string>(list: readonly T[], value: string, fallback: T): T =>
  (list as readonly string[]).includes(value) ? (value as T) : fallback;

export interface DomainTrip {
  readonly trip: Trip;
  readonly plan: TripPlan;
  readonly pending: PendingTripPayload;
}

/** Portable → dominio V1, con avisos de todo lo que ajusta. `at` es el instante de la escritura. */
export function toDomain(
  portable: PortableTrip,
  at: Instant,
  warnings: ImportWarning[],
): DomainTrip {
  const { core, pending } = splitPendingPayload(portable);
  const tripId = core.id as TripId;
  const warn = (code: ImportWarning['code'], detail: string) =>
    warnings.push({ code, tripId: portable.legacy?.id || portable.id, detail });
  const idMap = portable.legacy?.idMap ?? {};
  const legacy = (id: string) => {
    const value = idMap[id];
    const parsed = value ? parseLegacyId(value) : null;
    return parsed ? { legacyId: parsed } : {};
  };
  const meta = metadata(core.createdAt, core.updatedAt, at);
  const base = core.tripMeta.baseCurrency;

  // --- Plan (primero: los integrantes y orígenes referencian sus paradas, C11) ---
  const routes: Route[] = core.routes.map((r, i) => toRoute(r, i, at, legacy, warn));
  const agenda = routes.find((r) => r.id === core.agendaRouteId) ?? routes[0]!;
  const stopByName = (name: string, where: string): StopId | null => {
    const key = normalizeForComparison(name);
    if (!key) return null;
    const matches = agenda.stops.filter((s) => normalizeForComparison(s.place.name) === key);
    if (matches.length === 0) {
      warn('STOP_NOT_FOUND', where);
      return null;
    }
    if (matches.length > 1) warn('AMBIGUOUS_STOP_NAME', where);
    return matches[0]!.id;
  };
  const style = core.routeConfig;
  const plan: TripPlan = {
    tripId,
    routes,
    agendaRouteId: agenda.id,
    editingRouteId: routes.find((r) => r.id === core.activeRouteId)?.id ?? agenda.id,
    paintedCountries: toPaintedCountries(core.selectedCountries, warn),
    budget: {
      tier: oneOf(BUDGET_TIERS, core.budgetTier, 'mid'),
      displayCurrency: core.budgetCurrency,
    },
    routeStyle: {
      curveStyle: oneOf(CURVE_STYLES, style.curveStyle, 'arc'),
      dashStyle: oneOf(DASH_STYLES, style.dashStyle, 'animated'),
      width: Number.isFinite(style.width) && style.width > 0 ? style.width : 2.2,
      curvature: clamp(style.curvature, 0, 85, 35),
      colorMode: oneOf(COLOR_MODES, style.colorMode, 'custom'),
      color: HEX.test(style.color) ? style.color : '#38bdf8',
      opacity: clamp(style.opacity, 0, 1, 0.9),
      showArrows: style.showArrows,
      showRoutes: core.showRoutes,
    },
    meta,
  };

  // --- Trip ---
  const origins = toOrigins(core.tripMeta.origins, legacy, stopByName, warn);
  const originIds = new Set(origins.map((o) => o.id));
  const members: Member[] = core.tripMeta.travelers.map((t, i) =>
    toMember(t, i, originIds, legacy, stopByName, warn),
  );
  const title = cleanText(core.tripMeta.title) || 'Viaje sin título';
  const start = core.tripMeta.startDate ? parseLocalDate(core.tripMeta.startDate) : null;
  let end = core.tripMeta.endDate ? parseLocalDate(core.tripMeta.endDate) : null;
  if (core.tripMeta.startDate && !start) warn('VALUE_DEFAULTED', 'tripMeta.startDate');
  if (core.tripMeta.endDate && !end) warn('VALUE_DEFAULTED', 'tripMeta.endDate');
  if (start && end && end < start) {
    warn('VALUE_DEFAULTED', 'tripMeta.endDate:antes del inicio');
    end = null;
  }
  const membersMin = Math.min(MEMBERS_LIMIT, Math.max(1, Math.trunc(core.tripMeta.membersMin)));
  let membersMax = Math.min(MEMBERS_LIMIT, Math.trunc(core.tripMeta.membersMax));
  if (!(membersMax >= membersMin)) {
    warn('VALUE_DEFAULTED', 'tripMeta.membersMax');
    membersMax = membersMin;
  }
  const goal = core.tripMeta.estimatedBudget;
  const goalAmount =
    goal.amount > 0 ? toMoney(goal.amount, goal.currency, 'estimatedBudget', warn) : null;
  const trip: Trip = {
    id: tripId,
    ...(portable.legacy?.id ? legacyIdOf(portable.legacy.id) : {}),
    definition: {
      title,
      dates: { start, end },
      membersMin,
      membersMax,
      baseCurrency: base,
      budgetGoal: goalAmount ? { scope: goal.scope, amount: goalAmount } : null,
      cover: null,
    },
    members,
    origins,
    // Los subgrupos legacy viajan en el payload pendiente (B1): pueden referenciar integrantes borrados.
    groups: [],
    fieldsConfig: { ...core.tripMeta.memberFieldsConfig },
    meta,
  };
  return { trip, plan, pending };
}

/** Dominio V1 → portable. `pending` aporta lo que V1 aún no modela (B1). */
export function fromDomain(
  trip: Trip,
  plan: TripPlan | null,
  pending: PendingTripPayload | null,
): PortableTrip {
  const routes = plan?.routes ?? [];
  const agenda = routes.find((r) => r.id === plan?.agendaRouteId) ?? routes[0];
  const stopName = (id: StopId | null): string =>
    (id && (agenda?.stops.find((s) => s.id === id) ?? findStop(routes, id))?.place.name) || '';
  const d = trip.definition;
  const core: PortableTrip = {
    id: trip.id,
    createdAt: trip.meta.createdAt,
    updatedAt: trip.meta.updatedAt,
    tripMeta: {
      title: d.title,
      startDate: d.dates.start ?? '',
      endDate: d.dates.end ?? '',
      membersMin: d.membersMin,
      membersMax: d.membersMax,
      baseCurrency: d.baseCurrency,
      coverImage: '',
      estimatedBudget: d.budgetGoal
        ? {
            scope: d.budgetGoal.scope,
            amount: toDecimal(d.budgetGoal.amount),
            currency: d.budgetGoal.amount.currency,
          }
        : { scope: 'person', amount: 0, currency: d.baseCurrency },
      travelers: trip.members.map((m) => fromMember(m, stopName)),
      origins: trip.origins.map((o) => fromOrigin(o, stopName)),
      memberFieldsConfig: { ...trip.fieldsConfig },
    },
    selectedCountries: fromPaintedCountries(plan?.paintedCountries ?? {}),
    routes: routes.map(fromRoute),
    agendaRouteId: plan?.agendaRouteId ?? '',
    activeRouteId: plan?.editingRouteId ?? '',
    showRoutes: plan?.routeStyle.showRoutes ?? true,
    routeConfig: plan
      ? {
          curveStyle: plan.routeStyle.curveStyle,
          dashStyle: plan.routeStyle.dashStyle,
          width: plan.routeStyle.width,
          curvature: plan.routeStyle.curvature,
          colorMode: plan.routeStyle.colorMode,
          color: plan.routeStyle.color,
          opacity: plan.routeStyle.opacity,
          showArrows: plan.routeStyle.showArrows,
        }
      : {
          curveStyle: 'arc',
          dashStyle: 'animated',
          width: 2.2,
          curvature: 35,
          colorMode: 'custom',
          color: '#38bdf8',
          opacity: 0.9,
          showArrows: true,
        },
    budgetTier: plan?.budget.tier ?? 'mid',
    budgetCurrency: plan?.budget.displayCurrency ?? d.baseCurrency,
    booking: {
      approved: false,
      routeApproved: false,
      budgetApproved: false,
      membersConfirmed: false,
      items: [],
      payments: [],
      fund: { closed: false, contributions: [] },
      subgroups: [],
      checklist: [],
    },
    agenda: { entries: [], meta: {} },
    history: [],
    ...legacyTraceOf(trip, plan),
  };
  const merged = mergePendingPayload(core, pending);
  // Grupos creados en V1 (aún sin UI en S03) se suman a los subgrupos legacy del payload.
  const v1Groups = trip.groups.map(fromGroup);
  return v1Groups.length
    ? {
        ...merged,
        booking: { ...merged.booking, subgroups: [...merged.booking.subgroups, ...v1Groups] },
      }
    : merged;
}

// ---------------------------------------------------------------- piezas

function metadata(createdAt: string, updatedAt: string, at: Instant) {
  const created = parseInstant(createdAt) ?? at;
  const updated = parseInstant(updatedAt) ?? created;
  return { createdAt: created, updatedAt: updated >= created ? updated : created, version: 1 };
}

const legacyIdOf = (id: string) => {
  const parsed = parseLegacyId(id);
  return parsed ? { legacyId: parsed } : {};
};

function legacyTraceOf(trip: Trip, plan: TripPlan | null): { legacy?: LegacyTrace } {
  if (!trip.legacyId) return {};
  const idMap: Record<string, string> = {};
  const add = (e: { id: string; legacyId?: string }) => {
    if (e.legacyId) idMap[e.id] = e.legacyId;
  };
  trip.members.forEach(add);
  trip.origins.forEach(add);
  plan?.routes.forEach((r) => {
    add(r);
    r.stops.forEach(add);
  });
  return { legacy: { id: trip.legacyId, idMap } };
}

const clamp = (v: number, min: number, max: number, fallback: number) =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

type Warn = (code: ImportWarning['code'], detail: string) => void;
type Legacy = (id: string) => { legacyId?: LegacyId };

function toMoney(amount: number, currency: Currency, where: string, warn: Warn): Money | null {
  const money = moneyFromDecimal(amount, currency);
  if (!money.ok) {
    warn('VALUE_DEFAULTED', where);
    return null;
  }
  if (toDecimal(money.value) !== amount) warn('AMOUNT_ROUNDED', where);
  return money.value;
}

function toRoute(r: PortableRoute, index: number, at: Instant, legacy: Legacy, warn: Warn): Route {
  const name = cleanText(r.name).slice(0, ROUTE_NAME_MAX).trim() || `Ruta ${index + 1}`;
  const stops: Stop[] = [];
  for (const s of r.pinnedCities) {
    const point = geoPoint(s.lat, s.lon);
    if (!point.ok) {
      // m2 (pendiente del PO): una parada sin coordenadas válidas no cabe en el modelo y se omite.
      warn('STOP_WITHOUT_COORDINATES', `stop:${s.id}`);
      continue;
    }
    stops.push(toStop(s, point.value, legacy, warn));
  }
  return {
    id: r.id as RouteId,
    ...legacy(r.id),
    name,
    createdAt: parseInstant(r.createdAt) ?? at,
    stops,
  };
}

function toStop(
  s: PortableStop,
  point: { lat: number; lon: number },
  legacy: Legacy,
  warn: Warn,
): Stop {
  const rate = (value: number | undefined, where: string): Money | undefined => {
    if (value === undefined) return undefined;
    if (value < 0) {
      warn('VALUE_DEFAULTED', where);
      return undefined;
    }
    return toMoney(value, 'EUR', where, warn) ?? undefined;
  };
  const lodging = rate(s.customLodgingCostEur, 'stop.customLodgingCostEur');
  const food = rate(s.customFoodCostEur, 'stop.customFoodCostEur');
  const leg = rate(s.customLegCostEur, 'stop.customLegCostEur');
  const category = oneOf(COUNTRY_CATEGORIES, s.category, 'visited');
  return {
    id: s.id as StopId,
    ...legacy(s.id),
    place: {
      name: cleanText(s.name) || 'Parada',
      countryKey: countryKeyFromAtlasName(s.countryEn),
      countryNameEs: s.countryEs,
      countryNameEn: s.countryEn,
      point,
    },
    nights: Math.max(0, Math.round(s.nights)),
    transportFromPrev: isTransportMode(s.transportFromPrev) ? s.transportFromPrev : 'plane',
    connectedFromPrev: s.connectFromPrev,
    customRates: {
      ...(lodging ? { lodging } : {}),
      ...(food ? { food } : {}),
      ...(leg ? { leg } : {}),
    },
    paint: { color: HEX.test(s.color) ? s.color : CATEGORY_COLOR[category]!, category },
  };
}

function fromRoute(r: Route): PortableRoute {
  return {
    id: r.id,
    name: r.name,
    createdAt: r.createdAt,
    pinnedCities: r.stops.map((s): PortableStop => ({
      id: s.id,
      name: s.place.name,
      countryEs: s.place.countryNameEs,
      countryEn: s.place.countryNameEn,
      lat: s.place.point.lat,
      lon: s.place.point.lon,
      color: s.paint.color,
      category: s.paint.category,
      connectFromPrev: s.connectedFromPrev,
      transportFromPrev: s.transportFromPrev,
      nights: s.nights,
      ...(s.customRates.lodging ? { customLodgingCostEur: toDecimal(s.customRates.lodging) } : {}),
      ...(s.customRates.food ? { customFoodCostEur: toDecimal(s.customRates.food) } : {}),
      ...(s.customRates.leg ? { customLegCostEur: toDecimal(s.customRates.leg) } : {}),
    })),
  };
}

const findStop = (routes: readonly Route[], id: StopId): Stop | undefined =>
  routes.flatMap((r) => r.stops).find((s) => s.id === id);

function toPaintedCountries(
  countries: Readonly<Record<string, PortableCountry>>,
  warn: Warn,
): TripPlan['paintedCountries'] {
  const out: Record<string, PaintedCountry> = {};
  for (const [key, c] of Object.entries(countries)) {
    const clean = key.trim();
    if (isUnsafeKey(clean)) {
      warn('UNSAFE_KEY_DROPPED', `selectedCountries.${clean}`);
      continue;
    }
    if (!clean) {
      warn('VALUE_DEFAULTED', 'selectedCountries:clave vacía');
      continue;
    }
    const category = oneOf(COUNTRY_CATEGORIES, c.category, 'visited');
    out[clean] = {
      color: HEX.test(c.color) ? c.color : CATEGORY_COLOR[category]!,
      category,
      nameEs: c.nameEs,
      nameEn: c.nameEn,
    };
  }
  return out as Record<CountryKey, PaintedCountry>;
}

function fromPaintedCountries(
  countries: TripPlan['paintedCountries'],
): Record<string, PortableCountry> {
  return Object.fromEntries(
    Object.entries(countries).map(([key, c]) => [
      key,
      { color: c.color, category: c.category, nameEs: c.nameEs, nameEn: c.nameEn },
    ]),
  );
}

const mode = (value: string, where: string, warn: Warn): TransportMode | null => {
  if (!value) return null;
  if (isTransportMode(value)) return value;
  warn('VALUE_DEFAULTED', where);
  return null;
};

function toOrigins(
  origins: readonly PortableOrigin[],
  legacy: Legacy,
  stopByName: (name: string, where: string) => StopId | null,
  warn: Warn,
): Origin[] {
  const used = new Set<string>();
  return origins.map((o, i) => {
    let name = cleanText(o.name) || `Origen ${i + 1}`;
    // Los nombres de origen son únicos en V1 (RN-15): un duplicado se renombra con aviso.
    for (let n = 2; used.has(normalizeForComparison(name)); n++) {
      name = `${cleanText(o.name) || 'Origen'} (${n})`;
      if (n === 2) warn('VALUE_DEFAULTED', `origin.name:${o.id}`);
    }
    used.add(normalizeForComparison(name));
    const point = o.lat !== null && o.lon !== null ? geoPoint(o.lat, o.lon) : null;
    return {
      id: o.id as OriginId,
      ...legacy(o.id),
      name,
      countryName: cleanText(o.countryEs),
      point: point?.ok ? point.value : null,
      preferences: {
        joinStopId: stopByName(o.joinCity, `origin.joinCity:${o.id}`),
        leaveStopId: stopByName(o.leaveCity, `origin.leaveCity:${o.id}`),
        arrivalMode: mode(o.arrivalMode, 'origin.arrivalMode', warn),
        departureMode: mode(o.departureMode, 'origin.departureMode', warn),
      },
    };
  });
}

function fromOrigin(o: Origin, stopName: (id: StopId | null) => string): PortableOrigin {
  return {
    id: o.id,
    name: o.name,
    countryEs: o.countryName,
    lat: o.point?.lat ?? null,
    lon: o.point?.lon ?? null,
    joinCity: stopName(o.preferences.joinStopId),
    leaveCity: stopName(o.preferences.leaveStopId),
    arrivalMode: o.preferences.arrivalMode ?? '',
    departureMode: o.preferences.departureMode ?? '',
  };
}

function toMember(
  t: PortableTraveler,
  index: number,
  originIds: ReadonlySet<string>,
  legacy: Legacy,
  stopByName: (name: string, where: string) => StopId | null,
  warn: Warn,
): Member {
  const role = ROLE_FROM_LEGACY[t.role];
  if (!role) warn('VALUE_DEFAULTED', `traveler.role:${t.id}`);
  if (!HEX.test(t.color)) warn('VALUE_DEFAULTED', `traveler.color:${t.id}`);
  let livesIn: Member['livesIn'] = null;
  if (t.livesIn === LIVES_AT_DESTINATION) livesIn = DOMAIN_DESTINATION;
  else if (t.livesIn && originIds.has(t.livesIn)) livesIn = t.livesIn as OriginId;
  else if (t.livesIn) warn('ORPHAN_REFERENCE', `livesIn:${t.id}`);
  const personalData: Record<string, string> = {};
  for (const field of PERSONAL_DATA_FIELDS) {
    const value = cleanText(t[field]);
    if (!value) continue;
    if (field === 'birthDate' && !parseLocalDate(value)) {
      warn('VALUE_DEFAULTED', `traveler.birthDate:${t.id}`);
      continue;
    }
    personalData[field] = value;
  }
  return {
    id: t.id as MemberId,
    ...legacy(t.id),
    name: cleanText(t.name) || `Integrante ${index + 1}`,
    role: role ?? 'traveler',
    status: t.status,
    color: HEX.test(t.color) ? t.color : PALETTE[index % PALETTE.length]!,
    travelerProfileId: isUuid(t.viajeroId) ? (t.viajeroId as TravelerProfileId) : null,
    livesIn,
    itinerary: {
      joinStopId: stopByName(t.joinCity, `traveler.joinCity:${t.id}`),
      leaveStopId: stopByName(t.leaveCity, `traveler.leaveCity:${t.id}`),
      arrivalMode: mode(t.arrivalMode, 'traveler.arrivalMode', warn),
      departureMode: mode(t.departureMode, 'traveler.departureMode', warn),
      returnTo: t.returnTo,
    },
    personalData: personalData as Member['personalData'],
  };
}

function fromMember(m: Member, stopName: (id: StopId | null) => string): PortableTraveler {
  const pd = m.personalData;
  return {
    id: m.id,
    name: m.name,
    birthDate: pd.birthDate ?? '',
    document: pd.document ?? '',
    city: pd.city ?? '',
    country: pd.country ?? '',
    phone: pd.phone ?? '',
    email: pd.email ?? '',
    role: ROLE_TO_LEGACY[m.role],
    status: m.status,
    color: m.color,
    viajeroId: m.travelerProfileId ?? '',
    livesIn: m.livesIn === DOMAIN_DESTINATION ? LIVES_AT_DESTINATION : (m.livesIn ?? ''),
    joinCity: stopName(m.itinerary.joinStopId),
    leaveCity: stopName(m.itinerary.leaveStopId),
    returnTo: m.itinerary.returnTo,
    arrivalMode: m.itinerary.arrivalMode ?? '',
    departureMode: m.itinerary.departureMode ?? '',
  };
}

function fromGroup(g: Group): PortableSubgroup {
  return {
    id: g.id as GroupId,
    name: g.name,
    types: g.types.map((t) => GROUP_TYPE_TO_LEGACY[t]),
    memberIds: [...g.memberIds],
  };
}

import { inspectDataUrl, type AttachmentKind } from '../../domain/import-limits';
import type { ImportWarning } from '../../domain/import-plan';
import {
  CURRENCIES,
  isUnsafeKey,
  LIVES_AT_DESTINATION,
  type CurrencyCode,
  type FieldRequirement,
  type PortableAgendaEntry,
  type PortableBooking,
  type PortableBookingItem,
  type PortableChecklistTask,
  type PortableContribution,
  type PortableCountry,
  type PortableExperience,
  type PortableHistoryEntry,
  type PortableOrigin,
  type PortablePayment,
  type PortableRoute,
  type PortableRouteConfig,
  type PortableStop,
  type PortableSubgroup,
  type PortableTraveler,
  type PortableTrip,
} from '../../domain/portable-trip';

/**
 * Normalizador del ACL legacy (ADR-005): replica `normalizeTripObject` (legacy l. 5603–5679) y
 * `migrateV30Origins` (l. 13597–13627) sobre un valor `unknown`, **sin** sus efectos laterales:
 * - no usa `Date.now`/`Math.random`: los ids que faltan se generan deterministas (`*_missing_<n>`),
 *   para que leer dos veces la misma fuente dé lo mismo (idempotencia);
 * - valida tipos, monedas, fechas, URLs y adjuntos (D-27), y avisa de todo lo que corrige o descarta.
 */

export interface NormalizeContext {
  /** Instante para `createdAt`/`updatedAt` que falten (el legacy usa «ahora»). */
  readonly now: string;
  /** Posición del viaje en la fuente, para los ids deterministas que falten. */
  readonly index: number;
  readonly warnings: ImportWarning[];
}

export const MAX_TRIP_ROUTES = 3;
export const ROUTE_NAME_MAX = 40;
const ORIGIN_GROUP_TYPE = 'Origen';
const TRAVELER_PALETTE = [
  '#22d3ee',
  '#fbbf24',
  '#10b981',
  '#f43f5e',
  '#84cc16',
  '#38bdf8',
  '#fb923c',
  '#ec4899',
];
export const DEFAULT_ROUTE_CONFIG: PortableRouteConfig = {
  curveStyle: 'arc',
  dashStyle: 'animated',
  width: 2.2,
  curvature: 35,
  colorMode: 'custom',
  color: '#38bdf8',
  opacity: 0.9,
  showArrows: true,
};
export const DEFAULT_CHECKLIST: readonly PortableChecklistTask[] = [
  { id: 'chk_1', text: 'Verificar vigencia de pasaportes y visados', done: false },
  { id: 'chk_2', text: 'Contratar seguro médico de viaje', done: false },
  { id: 'chk_3', text: 'Activar eSIM / roaming internacional', done: false },
  { id: 'chk_4', text: 'Confirmar equipaje permitido en vuelos y trenes', done: false },
];

type Raw = Record<string, unknown>;

export const isObject = (v: unknown): v is Raw =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown): Raw => (isObject(v) ? v : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** `valor || def` del legacy, restringido a strings (los números se convierten). */
const str = (v: unknown, def = ''): string =>
  typeof v === 'string' ? v || def : typeof v === 'number' && Number.isFinite(v) ? String(v) : def;
const finite = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const bool = (v: unknown, def = false): boolean => (typeof v === 'boolean' ? v : def);

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

/** `normalizeText` del legacy (l. 6974): sin tildes, minúsculas y sin espacios sobrantes. */
export function normalizeText(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

const KNOWN = {
  trip: [
    'id',
    'createdAt',
    'updatedAt',
    'tripMeta',
    'selectedCountries',
    'pinnedCities',
    'routes',
    'agendaRouteId',
    'activeRouteId',
    'showRoutes',
    'routeConfig',
    'budgetTier',
    'budgetCurrency',
    'booking',
    'agenda',
    'history',
  ],
  meta: [
    'title',
    'startDate',
    'endDate',
    'membersMin',
    'membersMax',
    'baseCurrency',
    'coverImage',
    'estimatedBudget',
    'travelers',
    'origins',
    'memberFieldsConfig',
  ],
  traveler: [
    'id',
    'name',
    'birthDate',
    'document',
    'city',
    'country',
    'phone',
    'email',
    'role',
    'status',
    'color',
    'viajeroId',
    'livesIn',
    'originCity',
    'joinCity',
    'leaveCity',
    'returnTo',
    'arrivalMode',
    'departureMode',
  ],
  stop: [
    'id',
    'name',
    'countryEs',
    'countryEn',
    'lat',
    'lon',
    'color',
    'category',
    'connectFromPrev',
    'transportFromPrev',
    'nights',
    'customLodgingCostEur',
    'customFoodCostEur',
    'customLegCostEur',
  ],
} as const;

export function normalizeLegacyTrip(input: unknown, ctx: NormalizeContext): PortableTrip {
  const t = obj(input);
  const rawMeta = obj(t['tripMeta']);
  const tripId = str(t['id']) || `trip_missing_${ctx.index + 1}`;
  const warn = (code: ImportWarning['code'], detail?: string) =>
    ctx.warnings.push({ code, tripId, ...(detail !== undefined ? { detail } : {}) });
  if (!str(t['id'])) warn('MISSING_ID_GENERATED', 'trip');

  const unknown = [
    ...unknownKeys(t, KNOWN.trip, ''),
    ...unknownKeys(rawMeta, KNOWN.meta, 'tripMeta.'),
  ];

  const currency = (v: unknown, def: CurrencyCode, field: string): CurrencyCode => {
    if (typeof v === 'string' && (CURRENCIES as readonly string[]).includes(v))
      return v as CurrencyCode;
    if (v !== undefined && v !== null && v !== '') warn('VALUE_DEFAULTED', field);
    return def;
  };
  const date = (v: unknown, field: string): string => {
    const s = str(v);
    if (s === '' || DATE.test(s)) return s;
    warn('VALUE_DEFAULTED', field);
    return '';
  };
  const attachment = (v: unknown, kind: AttachmentKind, field: string): string => {
    const s = str(v);
    if (s === '') return '';
    const checked = inspectDataUrl(s, kind);
    if (checked.ok) return s;
    warn('ATTACHMENT_DROPPED', `${field}:${checked.error}`);
    return '';
  };
  const amount = (v: unknown, field: string): number => {
    const n = finite(v);
    if (n === null) {
      if (v !== undefined && v !== null && v !== '') warn('VALUE_DEFAULTED', field);
      return 0;
    }
    return n;
  };

  // --- tripMeta (l. 5647–5665) ---
  const budgetCurrencyRaw = t['budgetCurrency'];
  const baseCurrency = currency(
    str(rawMeta['baseCurrency']) || budgetCurrencyRaw || 'EUR',
    'EUR',
    'tripMeta.baseCurrency',
  );
  const rawTravelers = arr(rawMeta['travelers']);
  const travelers: (PortableTraveler & { originCity: string })[] = rawTravelers.map((x, i) => {
    const tr = obj(x);
    unknown.push(...unknownKeys(tr, KNOWN.traveler, 'travelers[].'));
    if (!str(tr['id'])) warn('MISSING_ID_GENERATED', `traveler[${i}]`);
    return {
      id: str(tr['id']) || `trv_missing_${i}`,
      name: str(tr['name']) || `Integrante ${i + 1}`,
      birthDate: str(tr['birthDate']),
      document: str(tr['document']),
      city: str(tr['city']),
      country: str(tr['country']),
      phone: str(tr['phone']),
      email: str(tr['email']),
      role: str(tr['role']) || 'Viajero',
      status:
        tr['status'] === 'pending' || tr['status'] === 'inactive' ? tr['status'] : 'confirmed',
      color: str(tr['color']) || TRAVELER_PALETTE[i % TRAVELER_PALETTE.length]!,
      viajeroId: str(tr['viajeroId']),
      livesIn: str(tr['livesIn']),
      originCity: str(tr['originCity']),
      joinCity: str(tr['joinCity']),
      leaveCity: str(tr['leaveCity']),
      returnTo: str(tr['returnTo']),
      arrivalMode: str(tr['arrivalMode']),
      departureMode: str(tr['departureMode']),
    };
  });
  const origins: PortableOrigin[] = arr(rawMeta['origins']).map((x, i) => {
    const o = obj(x);
    if (!str(o['id'])) warn('MISSING_ID_GENERATED', `origin[${i}]`);
    return {
      id: str(o['id']) || `org_missing_${i}`,
      name: str(o['name']),
      countryEs: str(o['countryEs']),
      lat: finite(o['lat']),
      lon: finite(o['lon']),
      joinCity: str(o['joinCity']),
      leaveCity: str(o['leaveCity']),
      arrivalMode: str(o['arrivalMode']),
      departureMode: str(o['departureMode']),
    };
  });
  const fields = obj(rawMeta['memberFieldsConfig']);
  const req = (v: unknown): FieldRequirement => (v === 'required' ? 'required' : 'optional');
  const budget = obj(rawMeta['estimatedBudget']);

  // --- rutas y paradas (l. 5628–5643) ---
  const normCities = (list: unknown, routeIdx: number): PortableStop[] =>
    arr(list).flatMap((x, idx): PortableStop[] => {
      const c = obj(x);
      const lat = finite(c['lat']);
      const lon = finite(c['lon']);
      unknown.push(...unknownKeys(c, KNOWN.stop, 'stop.'));
      if (lat === null || lon === null) {
        warn('STOP_WITHOUT_COORDINATES', `stop[${routeIdx}][${idx}]`);
        return [];
      }
      if (!str(c['id'])) warn('MISSING_ID_GENERATED', `stop[${routeIdx}][${idx}]`);
      const stop: PortableStop = {
        id: str(c['id']) || `stop_missing_${routeIdx}_${idx}`,
        name: str(c['name']),
        countryEs: str(c['countryEs']),
        countryEn: str(c['countryEn']),
        lat,
        lon,
        color: str(c['color']),
        category: str(c['category']),
        connectFromPrev: c['connectFromPrev'] !== false,
        transportFromPrev: str(c['transportFromPrev']) || 'plane',
        nights:
          typeof c['nights'] === 'number' && Number.isFinite(c['nights'])
            ? c['nights']
            : idx === 0
              ? 0
              : 2,
      };
      const extra: Record<string, number> = {};
      for (const f of ['customLodgingCostEur', 'customFoodCostEur', 'customLegCostEur']) {
        const n = finite(c[f]);
        if (n !== null) extra[f] = n;
      }
      return [{ ...stop, ...extra }];
    });

  const rawRoutes = arr(t['routes']);
  let routes: PortableRoute[];
  if (rawRoutes.length > 0) {
    if (rawRoutes.length > MAX_TRIP_ROUTES) warn('ROUTES_TRUNCATED', String(rawRoutes.length));
    routes = rawRoutes.slice(0, MAX_TRIP_ROUTES).map((x, i) => {
      const r = obj(x);
      return {
        id: str(r['id']) || `route_${i + 1}`,
        name: (str(r['name']) || `Ruta ${i + 1}`).slice(0, ROUTE_NAME_MAX),
        createdAt: str(r['createdAt']) || ctx.now,
        pinnedCities: normCities(r['pinnedCities'], i),
      };
    });
  } else {
    warn('ROUTES_MISSING');
    routes = [
      {
        id: 'route_1',
        name: 'Ruta 1',
        createdAt: ctx.now,
        pinnedCities: normCities(t['pinnedCities'], 0),
      },
    ];
  }
  const agendaRouteId = routes.some((r) => r.id === t['agendaRouteId'])
    ? (t['agendaRouteId'] as string)
    : routes[0]!.id;
  if (agendaRouteId !== t['agendaRouteId'] && rawRoutes.length > 0)
    warn('AGENDA_ROUTE_INVALID', str(t['agendaRouteId']));
  const activeRouteId = routes.some((r) => r.id === t['activeRouteId'])
    ? (t['activeRouteId'] as string)
    : agendaRouteId;

  // --- países ---
  const selectedCountries: Record<string, PortableCountry> = {};
  for (const [key, value] of Object.entries(obj(t['selectedCountries']))) {
    if (isUnsafeKey(key)) {
      warn('UNSAFE_KEY_DROPPED', `selectedCountries.${key}`);
      continue;
    }
    const c = obj(value);
    selectedCountries[key] = {
      color: str(c['color']),
      category: str(c['category']),
      nameEs: str(c['nameEs']),
      nameEn: str(c['nameEn']),
    };
  }

  // --- booking (l. 5670): mezcla superficial sobre el valor por defecto ---
  const hasBooking = isObject(t['booking']);
  const b = obj(t['booking']);
  const items: PortableBookingItem[] = arr(b['items']).map((x, i) => {
    const it = obj(x);
    if (!str(it['id'])) warn('MISSING_ID_GENERATED', `bookingItem[${i}]`);
    const item: PortableBookingItem = {
      id: str(it['id']) || `bki_missing_${i}`,
      ...(typeof it['sourceId'] === 'string' ? { sourceId: it['sourceId'] } : {}),
      ...(typeof it['routeStopId'] === 'string' ? { routeStopId: it['routeStopId'] } : {}),
      category: str(it['category']) || 'other',
      title: str(it['title']),
      location: str(it['location']),
      code: str(it['code']),
      url: safeUrl(str(it['url']), () => warn('URL_DROPPED', `bookingItem[${i}].url`)),
      notes: str(it['notes']),
      startDate: date(it['startDate'], `bookingItem[${i}].startDate`),
      endDate: date(it['endDate'], `bookingItem[${i}].endDate`),
      status: str(it['status']) || 'pending',
      cost: amount(it['cost'], `bookingItem[${i}].cost`),
      currency: currency(it['currency'], baseCurrency, `bookingItem[${i}].currency`),
      payerId: str(it['payerId']),
      participantIds: arr(it['participantIds']).filter((p): p is string => typeof p === 'string'),
      ...(typeof it['autoParticipants'] === 'boolean'
        ? { autoParticipants: it['autoParticipants'] }
        : {}),
      ...(typeof it['participantsManual'] === 'boolean'
        ? { participantsManual: it['participantsManual'] }
        : {}),
    };
    return item;
  });
  const payments: PortablePayment[] = arr(b['payments']).map((x, i) => {
    const p = obj(x);
    if (!str(p['id'])) warn('MISSING_ID_GENERATED', `payment[${i}]`);
    return {
      id: str(p['id']) || `pay_missing_${i}`,
      fromId: str(p['fromId']),
      toId: str(p['toId']),
      amount: amount(p['amount'], `payment[${i}].amount`),
      currency: currency(p['currency'], baseCurrency, `payment[${i}].currency`),
      type: p['type'] === 'partial' ? 'partial' : 'full',
      date: date(p['date'], `payment[${i}].date`),
      method: str(p['method']),
      notes: str(p['notes']),
      receiptName: str(p['receiptName']),
      receiptDataUrl: attachment(p['receiptDataUrl'], 'receipt', `payment[${i}].receipt`),
    };
  });
  const fundRaw = obj(b['fund']);
  const contributions: PortableContribution[] = arr(fundRaw['contributions']).map((x, i) => {
    const c = obj(x);
    if (!str(c['id'])) warn('MISSING_ID_GENERATED', `contribution[${i}]`);
    return {
      id: str(c['id']) || `fc_missing_${i}`,
      memberId: str(c['memberId']),
      amount: amount(c['amount'], `contribution[${i}].amount`),
      currency: currency(c['currency'], baseCurrency, `contribution[${i}].currency`),
      date: date(c['date'], `contribution[${i}].date`),
      method: str(c['method']),
      notes: str(c['notes']),
    };
  });
  const rawSubgroups = arr(b['subgroups']).map(obj);
  const checklist: readonly PortableChecklistTask[] = Array.isArray(b['checklist'])
    ? (b['checklist'] as unknown[]).map((x, i) => {
        const c = obj(x);
        return {
          id: str(c['id']) || `chk_missing_${i}`,
          text: str(c['text']),
          done: bool(c['done']),
        };
      })
    : DEFAULT_CHECKLIST;

  // --- migrateV30Origins (l. 13597–13627): grupos «Origen» y `originCity` sueltos → orígenes ---
  const agendaStops = routes.find((r) => r.id === agendaRouteId)!.pinnedCities;
  const v30 = migrateV30(travelers, origins, rawSubgroups, agendaStops, routes);
  if (v30.migrated) warn('V30_ORIGINS_MIGRATED', String(v30.created));
  const subgroups: PortableSubgroup[] = v30.subgroups.map((g, i) => ({
    id: str(g['id']) || `sg_missing_${i}`,
    name: str(g['name']),
    types: arr(g['types']).filter((x): x is string => typeof x === 'string'),
    memberIds: arr(g['memberIds']).filter((x): x is string => typeof x === 'string'),
  }));

  const booking: PortableBooking = {
    approved: bool(b['approved']),
    routeApproved: bool(b['routeApproved']),
    budgetApproved: bool(b['budgetApproved']),
    membersConfirmed: bool(b['membersConfirmed']),
    items: hasBooking ? items : [],
    payments,
    fund: { closed: bool(fundRaw['closed']), contributions },
    subgroups,
    checklist,
  };

  // --- agenda e historial ---
  const agendaRaw = obj(t['agenda']);
  const entries: PortableAgendaEntry[] = arr(agendaRaw['entries']).map((x, i) => {
    const e = obj(x);
    if (!str(e['id'])) warn('MISSING_ID_GENERATED', `agendaEntry[${i}]`);
    const time = str(e['time']);
    return {
      id: str(e['id']) || `ag_missing_${i}`,
      date: date(e['date'], `agendaEntry[${i}].date`),
      time: time === '' || TIME.test(time) ? time : '',
      type: str(e['type']) || 'note',
      location: str(e['location']),
      title: str(e['title']),
      notes: str(e['notes']),
    };
  });
  const meta: Record<string, PortableExperience> = {};
  for (const [key, value] of Object.entries(obj(agendaRaw['meta']))) {
    if (isUnsafeKey(key)) {
      warn('UNSAFE_KEY_DROPPED', `agenda.meta.${key}`);
      continue;
    }
    const m = obj(value);
    const rating = finite(m['rating']) ?? 0;
    meta[key] = {
      done: bool(m['done']),
      rating: Math.min(5, Math.max(0, Math.round(rating))),
      review: str(m['review']),
      photo: attachment(m['photo'], 'image', `agenda.meta.photo`),
    };
  }
  const history: PortableHistoryEntry[] = arr(t['history']).map((x, i) => {
    const h = obj(x);
    return {
      id: str(h['id']) || `hist_missing_${i}`,
      ts: str(h['ts']),
      category: str(h['category']),
      message: str(h['message']),
    };
  });

  if (unknown.length > 0) warn('UNKNOWN_FIELDS_DROPPED', [...new Set(unknown)].join(','));

  const membersMin = Math.max(1, Math.trunc(finite(rawMeta['membersMin']) ?? 0) || 2);
  const membersMax = Math.max(1, Math.trunc(finite(rawMeta['membersMax']) ?? 0) || 8);

  return {
    id: tripId,
    createdAt: str(t['createdAt']) || ctx.now,
    updatedAt: str(t['updatedAt']) || ctx.now,
    tripMeta: {
      title: str(rawMeta['title']) || 'Viaje sin título',
      startDate: date(rawMeta['startDate'], 'tripMeta.startDate'),
      endDate: date(rawMeta['endDate'], 'tripMeta.endDate'),
      membersMin,
      membersMax,
      baseCurrency,
      coverImage: attachment(rawMeta['coverImage'], 'image', 'tripMeta.coverImage'),
      estimatedBudget: {
        scope: budget['scope'] === 'group' ? 'group' : 'person',
        amount: finite(budget['amount']) ?? 0,
        currency: currency(
          str(budget['currency']) || str(rawMeta['baseCurrency']) || 'EUR',
          baseCurrency,
          'tripMeta.estimatedBudget.currency',
        ),
      },
      travelers: travelers.map(withoutOriginCity),
      origins: v30.origins,
      memberFieldsConfig: {
        birthDate: req(fields['birthDate']),
        document: req(fields['document']),
        city: req(fields['city']),
        country: req(fields['country']),
        phone: req(fields['phone']),
        email: req(fields['email']),
      },
    },
    selectedCountries,
    routes,
    agendaRouteId,
    activeRouteId,
    showRoutes: typeof t['showRoutes'] === 'boolean' ? t['showRoutes'] : true,
    routeConfig: normalizeRouteConfig(t['routeConfig']),
    budgetTier: str(t['budgetTier']) || 'mid',
    budgetCurrency: currency(
      str(budgetCurrencyRaw) || str(rawMeta['baseCurrency']) || 'EUR',
      baseCurrency,
      'budgetCurrency',
    ),
    booking,
    agenda: { entries, meta },
    history,
  };
}

/** `originCity` (V30) ya se ha convertido en origen: no forma parte del modelo. */
function withoutOriginCity(t: PortableTraveler & { originCity?: string }): PortableTraveler {
  const copy = { ...t };
  delete copy.originCity;
  return copy;
}

function normalizeRouteConfig(v: unknown): PortableRouteConfig {
  const c = obj(v);
  const d = DEFAULT_ROUTE_CONFIG;
  const s = (key: keyof PortableRouteConfig, def: string) =>
    typeof c[key] === 'string' ? (c[key] as string) : def;
  const n = (key: keyof PortableRouteConfig, def: number) => finite(c[key]) ?? def;
  return {
    curveStyle: s('curveStyle', d.curveStyle),
    dashStyle: s('dashStyle', d.dashStyle),
    width: n('width', d.width),
    curvature: n('curvature', d.curvature),
    colorMode: s('colorMode', d.colorMode),
    color: s('color', d.color),
    opacity: n('opacity', d.opacity),
    showArrows: bool(c['showArrows'], d.showArrows),
  };
}

function unknownKeys(o: Raw, known: readonly string[], prefix: string): string[] {
  return Object.keys(o)
    .filter((k) => !known.includes(k))
    .map((k) => `${prefix}${k}`);
}

/** Solo `http(s)`: el resto (p. ej. `javascript:`) se descarta con aviso (ADR-016, `SafeUrl`). */
export function safeUrl(url: string, onDrop: () => void): string {
  if (url === '') return '';
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return url;
  } catch {
    // URL relativa o mal formada.
  }
  onDrop();
  return '';
}

/**
 * `migrateV30Origins` sin efectos laterales. Diferencias conocidas con el legacy, todas
 * deterministas: el id de un origen creado es `org_v30_<n>` (el legacy usa `Date.now`), y las
 * coordenadas se buscan solo en las paradas del viaje (el catálogo `POPULAR_CITIES` es de planning,
 * S04); si no se encuentran quedan a `null`, que el legacy también admite.
 */
function migrateV30(
  travelers: (PortableTraveler & { originCity: string })[],
  existing: PortableOrigin[],
  subgroups: Raw[],
  agendaStops: readonly PortableStop[],
  routes: readonly PortableRoute[],
): { origins: PortableOrigin[]; subgroups: Raw[]; migrated: boolean; created: number } {
  const legacyGroups = subgroups.filter((g) => g['type'] === ORIGIN_GROUP_TYPE);
  const loose = travelers.filter((t) => t.originCity && !t.livesIn);
  const untyped = subgroups.some((g) => !Array.isArray(g['types']));
  if (!legacyGroups.length && !loose.length && !untyped) {
    return { origins: existing, subgroups, migrated: false, created: 0 };
  }
  const origins = [...existing];
  let created = 0;
  const dest = agendaStops[0];
  const coords = (name: string) => {
    const key = normalizeText(name);
    return routes.flatMap((r) => r.pinnedCities).find((c) => normalizeText(c.name) === key);
  };
  const resolve = (name: string, extra: Partial<PortableOrigin>): string => {
    if (!name) return '';
    if (dest && normalizeText(dest.name) === normalizeText(name) && !extra.joinCity) {
      return LIVES_AT_DESTINATION;
    }
    let o = origins.find((x) => normalizeText(x.name) === normalizeText(name));
    if (!o) {
      const c = coords(name);
      created++;
      o = {
        id: `org_v30_${created}`,
        name: c?.name ?? name,
        countryEs: c?.countryEs ?? '',
        lat: c ? c.lat : null,
        lon: c ? c.lon : null,
        joinCity: '',
        leaveCity: '',
        arrivalMode: 'plane',
        departureMode: 'plane',
        ...extra,
      };
      origins.push(o);
    }
    return o.id;
  };
  for (const g of legacyGroups) {
    const id = resolve(str(g['originCity']) || str(g['name']), {
      joinCity: str(g['joinCity']),
      leaveCity: str(g['leaveCity']),
      arrivalMode: str(g['arrivalMode']) || 'plane',
      departureMode: str(g['departureMode']) || 'plane',
    });
    for (const mid of arr(g['memberIds'])) {
      const idx = travelers.findIndex((t) => t.id === mid);
      const tr = travelers[idx];
      if (!tr || tr.livesIn) continue;
      travelers[idx] = {
        ...tr,
        livesIn: id,
        leaveCity:
          id === LIVES_AT_DESTINATION && str(g['leaveCity']) && !tr.leaveCity
            ? str(g['leaveCity'])
            : tr.leaveCity,
      };
    }
  }
  travelers.forEach((tr, i) => {
    if (tr.originCity && !tr.livesIn) travelers[i] = { ...tr, livesIn: resolve(tr.originCity, {}) };
  });
  const rest = subgroups
    .filter((g) => g['type'] !== ORIGIN_GROUP_TYPE)
    .map((g) => {
      if (Array.isArray(g['types'])) return g;
      const { type, ...others } = g;
      return { ...others, types: [str(type) || 'Grupo'] };
    });
  return { origins, subgroups: rest, migrated: true, created };
}

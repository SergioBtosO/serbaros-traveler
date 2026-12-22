import { stripNative } from './native-sections';
import {
  agendaRoute,
  omitKey,
  PERSONAL_DATA_FIELDS,
  type ConsumedLegacy,
  type PortableProfile,
  type PortableTrip,
  type PortableTraveler,
} from './portable-trip';

/**
 * Marca y versión del respaldo nativo de Traveler V1. v5 (ADR-014) es el modelo v4 normalizado; v6
 * (adenda S05 de ADR-005) añade por viaje las secciones nativas `v1` (reservas y agenda) y, en los
 * respaldos locales, `legacyConsumed`. Se leen las dos.
 */
export const NATIVE_FORMAT = 'serbaros-traveler-backup';
export const NATIVE_VERSION = 6;
export const NATIVE_READABLE_VERSIONS: readonly number[] = [5, 6];

export interface ExportOptions {
  /** Datos personales de los integrantes y localizadores de reservas (ADR-007, D-07: **no** por defecto). */
  readonly includePersonalData: boolean;
  /** Portadas, fotos y recibos (D-27: **no** por defecto; D-46: la portada y las fotos de V1, incrustadas). */
  readonly includeAttachments: boolean;
}

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  includePersonalData: false,
  includeAttachments: false,
};

export interface NativeBackup {
  readonly format: typeof NATIVE_FORMAT;
  readonly version: typeof NATIVE_VERSION;
  readonly exportedAt: string;
  readonly activeTripId: string | null;
  readonly options: ExportOptions;
  readonly profile: PortableProfile | null;
  readonly trips: readonly PortableTrip[];
}

/** Qué se ha quitado del respaldo, para avisar de que no restaura el viaje completo (ADR-007). */
export interface ExportExclusions {
  readonly personalDataFields: number;
  readonly bookingCodes: number;
  readonly attachments: number;
}

/** Aplica las opciones de exportación a un viaje y cuenta lo excluido. */
export function stripTrip(
  trip: PortableTrip,
  options: ExportOptions,
): { trip: PortableTrip; excluded: ExportExclusions } {
  let personal = 0;
  let codes = 0;
  let attachments = 0;
  let travelers: readonly PortableTraveler[] = trip.tripMeta.travelers;
  let items = trip.booking.items;
  if (!options.includePersonalData) {
    travelers = travelers.map((t) => {
      const clean: Record<string, unknown> = { ...t };
      for (const f of PERSONAL_DATA_FIELDS) {
        if (t[f] !== '') personal++;
        clean[f] = '';
      }
      return clean as unknown as PortableTraveler;
    });
    items = items.map((i) => {
      if (i.code !== '') codes++;
      return { ...i, code: '' };
    });
  }
  let coverImage = trip.tripMeta.coverImage;
  let payments = trip.booking.payments;
  let meta = trip.agenda.meta;
  if (!options.includeAttachments) {
    if (coverImage !== '') attachments++;
    coverImage = '';
    payments = payments.map((p) => {
      if (p.receiptDataUrl !== '') attachments++;
      return { ...p, receiptDataUrl: '' };
    });
    meta = Object.fromEntries(
      Object.entries(meta).map(([key, m]) => {
        if (m.photo !== '') attachments++;
        return [key, { ...m, photo: '' }];
      }),
    );
  }
  let v1 = trip.v1;
  if (v1) {
    const native = stripNative(v1, options);
    v1 = native.v1;
    codes += native.codes;
    attachments += native.attachments;
  }
  const legacyConsumed = trip.legacyConsumed && stripConsumed(trip.legacyConsumed, options);
  return {
    trip: {
      ...trip,
      tripMeta: { ...trip.tripMeta, travelers, coverImage },
      booking: { ...trip.booking, items, payments },
      agenda: { ...trip.agenda, meta },
      ...(v1 ? { v1 } : {}),
      ...(legacyConsumed ? { legacyConsumed } : {}),
    },
    excluded: { personalDataFields: personal, bookingCodes: codes, attachments },
  };
}

/** El original consumido sigue las mismas opciones (no cuenta: no es un dato visible). */
function stripConsumed(consumed: ConsumedLegacy, options: ExportOptions): ConsumedLegacy {
  const booking =
    consumed.booking && !options.includePersonalData
      ? { ...consumed.booking, items: consumed.booking.items.map((i) => ({ ...i, code: '' })) }
      : consumed.booking;
  const agenda =
    consumed.agenda && !options.includeAttachments
      ? {
          ...consumed.agenda,
          meta: Object.fromEntries(
            Object.entries(consumed.agenda.meta).map(([k, m]) => [k, { ...m, photo: '' }]),
          ),
        }
      : consumed.agenda;
  const payments =
    consumed.payments && !options.includeAttachments
      ? consumed.payments.map((p) => ({ ...p, receiptDataUrl: '' }))
      : consumed.payments;
  return {
    ...(booking ? { booking } : {}),
    ...(agenda ? { agenda } : {}),
    ...(payments ? { payments } : {}),
    ...(consumed.fund ? { fund: consumed.fund } : {}),
  };
}

export function buildNativeBackup(input: {
  readonly exportedAt: string;
  readonly activeTripId: string | null;
  readonly options: ExportOptions;
  readonly profile: PortableProfile | null;
  readonly trips: readonly PortableTrip[];
}): { backup: NativeBackup; excluded: ExportExclusions } {
  const stripped = input.trips.map((t) => stripTrip(t, input.options));
  const excluded = stripped.reduce<ExportExclusions>(
    (acc, s) => ({
      personalDataFields: acc.personalDataFields + s.excluded.personalDataFields,
      bookingCodes: acc.bookingCodes + s.excluded.bookingCodes,
      attachments: acc.attachments + s.excluded.attachments,
    }),
    { personalDataFields: 0, bookingCodes: 0, attachments: 0 },
  );
  return {
    backup: {
      format: NATIVE_FORMAT,
      version: NATIVE_VERSION,
      exportedAt: input.exportedAt,
      activeTripId: input.activeTripId,
      options: input.options,
      profile: input.profile,
      trips: stripped.map((s) => s.trip),
    },
    excluded,
  };
}

/** Slug URL-safe para el nombre de archivo al exportar un único viaje. */
export function tripFileSlug(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
}

/**
 * Nombre del archivo de respaldo: `traveler-respaldo-<AAAA-MM-DD>.json`, o
 * `traveler-viaje-<titulo>-<AAAA-MM-DD>.json` cuando se exporta un único viaje seleccionado.
 */
export function backupFileName(exportedAt: string, singleTripTitle?: string): string {
  const date = exportedAt.slice(0, 10);
  if (singleTripTitle === undefined) return `traveler-respaldo-${date}.json`;
  const slug = tripFileSlug(singleTripTitle);
  return slug ? `traveler-viaje-${slug}-${date}.json` : `traveler-viaje-${date}.json`;
}

const UUID_IN_TEXT = /[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi;

/**
 * Vuelve a la forma v4 del legacy (`normalizeTripObject`): ids legacy según la traza y
 * `pinnedCities` derivado de la ruta de agenda. Sirve para el round-trip v4 → modelo → v4
 * (ADR-005) y para un futuro «exportar en formato legacy v4» (ADR-014, si el PO lo pide).
 * Los viajes sin traza conservan sus UUID.
 */
export function toLegacyTrip(trip: PortableTrip): Record<string, unknown> {
  const idMap = trip.legacy?.idMap ?? {};
  const back = (value: unknown): unknown => {
    if (typeof value === 'string') return value.replace(UUID_IN_TEXT, (u) => idMap[u] ?? u);
    if (Array.isArray(value)) return value.map(back);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([key, v]) => [back(key), back(v)]));
    }
    return value;
  };
  const rest = omitKey(trip, 'legacy');
  const body = back(rest) as Record<string, unknown>;
  const route = agendaRoute(trip);
  const pinned = route ? back(route.pinnedCities) : [];
  const meta = body['tripMeta'] as Record<string, unknown>;
  return {
    id: trip.legacy?.id ?? trip.id,
    createdAt: body['createdAt'],
    updatedAt: body['updatedAt'],
    tripMeta: {
      ...meta,
      // `normalizeTripObject` siempre escribe `originCity` (vacío tras `migrateV30Origins`).
      travelers: (meta['travelers'] as Record<string, unknown>[]).map(legacyTravelerOrder),
    },
    selectedCountries: body['selectedCountries'],
    pinnedCities: pinned,
    routes: body['routes'],
    agendaRouteId: body['agendaRouteId'],
    activeRouteId: body['activeRouteId'],
    showRoutes: body['showRoutes'],
    routeConfig: body['routeConfig'],
    budgetTier: body['budgetTier'],
    budgetCurrency: body['budgetCurrency'],
    booking: body['booking'],
    agenda: body['agenda'],
    history: body['history'],
  };
}

function legacyTravelerOrder(t: Record<string, unknown>): Record<string, unknown> {
  const { joinCity, leaveCity, returnTo, arrivalMode, departureMode, livesIn, ...head } = t;
  return {
    ...head,
    livesIn,
    originCity: '',
    joinCity,
    leaveCity,
    returnTo,
    arrivalMode,
    departureMode,
  };
}

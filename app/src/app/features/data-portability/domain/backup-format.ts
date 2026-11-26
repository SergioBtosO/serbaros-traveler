import {
  agendaRoute,
  omitKey,
  PERSONAL_DATA_FIELDS,
  type PortableProfile,
  type PortableTrip,
  type PortableTraveler,
} from './portable-trip';

/** Marca y versión del respaldo nativo de Traveler V1 (ADR-014: «el export nativo pasa a v5»). */
export const NATIVE_FORMAT = 'serbaros-traveler-backup';
export const NATIVE_VERSION = 5;

export interface ExportOptions {
  /** Datos personales de los integrantes y localizadores de reservas (ADR-007, D-07: **no** por defecto). */
  readonly includePersonalData: boolean;
  /** Portadas, fotos y recibos (D-27: **no** por defecto). */
  readonly includeAttachments: boolean;
}

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  includePersonalData: false,
  includeAttachments: false,
};

/** Valor crudo de una clave legacy guardado en el snapshot previo a migrar (ADR-005 §3). */
export interface LegacySourceSnapshot {
  readonly key: string;
  readonly checksum: string;
  readonly raw: string;
}

export interface NativeBackupV5 {
  readonly format: typeof NATIVE_FORMAT;
  readonly version: typeof NATIVE_VERSION;
  readonly exportedAt: string;
  readonly activeTripId: string | null;
  readonly options: ExportOptions;
  readonly profile: PortableProfile | null;
  readonly trips: readonly PortableTrip[];
  /** Solo en los snapshots previos a una migración: el valor exacto de cada clave legacy leída. */
  readonly legacySources?: readonly LegacySourceSnapshot[];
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
  return {
    trip: {
      ...trip,
      tripMeta: { ...trip.tripMeta, travelers, coverImage },
      booking: { ...trip.booking, items, payments },
      agenda: { ...trip.agenda, meta },
    },
    excluded: { personalDataFields: personal, bookingCodes: codes, attachments },
  };
}

export function buildNativeBackup(input: {
  readonly exportedAt: string;
  readonly activeTripId: string | null;
  readonly options: ExportOptions;
  readonly profile: PortableProfile | null;
  readonly trips: readonly PortableTrip[];
  readonly legacySources?: readonly LegacySourceSnapshot[];
}): { backup: NativeBackupV5; excluded: ExportExclusions } {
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
      ...(input.legacySources ? { legacySources: input.legacySources } : {}),
    },
    excluded,
  };
}

/** Nombre del archivo de respaldo: `traveler-respaldo-<AAAA-MM-DD>.json`. */
export function backupFileName(exportedAt: string): string {
  return `traveler-respaldo-${exportedAt.slice(0, 10)}.json`;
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

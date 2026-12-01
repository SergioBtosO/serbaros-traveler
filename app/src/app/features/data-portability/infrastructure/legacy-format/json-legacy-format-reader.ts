import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { PORTABILITY_ERRORS } from '../../application/data-portability-errors';
import { LegacyFormatReader } from '../../application/legacy-format-reader';
import {
  LEGACY_KEY_ORDER,
  LEGACY_KEYS,
  type LegacyStorageSnapshot,
} from '../../application/legacy-storage-reader';
import { NATIVE_FORMAT, NATIVE_READABLE_VERSIONS } from '../../domain/backup-format';
import { parseNativeSections } from './parse-native-sections';
import {
  IMPORT_ERRORS,
  type ImportWarning,
  type ParsedSource,
  type SourceFormat,
} from '../../domain/import-plan';
import { LEGACY_DUMP_FORMAT, LEGACY_DUMP_VERSION } from '../../domain/legacy-dump';
import {
  isUnsafeKey,
  type LegacyTrace,
  type PortableProfile,
  type PortableTrip,
} from '../../domain/portable-trip';
import { isObject, normalizeLegacyTrip } from './normalize-legacy-trip';

/** Los 5 campos v3 que el export unificado repite del viaje activo (l. 11759–11763). */
const V3_FIELDS = ['selectedCountries', 'pinnedCities', 'budgetTier', 'budgetCurrency', 'tripMeta'];

/**
 * Título del viaje que sale de v3/v2 sin `tripMeta`. El legacy pone el del preset real del
 * propietario (l. 5700); no se porta (ADR-007): se usa uno neutro. Decisión anotada para el PO.
 */
export const MIGRATED_TRIP_TITLE = 'Viaje recuperado';
export const MIGRATED_TRIP_ID = 'trip_migrated_1';
export const IMPORTED_SINGLE_TITLE = 'Viaje importado';

/** ACL `LegacyFormatReader` sobre JSON (ADR-005, ADR-014). Puro salvo `JSON.parse`. */
export class JsonLegacyFormatReader extends LegacyFormatReader {
  parseFile(text: string, now: string): Result<ParsedSource, DomainError> {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return err(PORTABILITY_ERRORS.jsonInvalid());
    }
    if (!isObject(data)) return err(PORTABILITY_ERRORS.formatUnknown());

    if (data['format'] === NATIVE_FORMAT) return this.parseNative(data, now);
    if (data['format'] === LEGACY_DUMP_FORMAT) return this.parseDump(data, now);

    const warnings: ImportWarning[] = [];
    // Prioridad del legacy (l. 11794 y 11813): con `trips[]` no vacío se ignoran los campos v3.
    if (Array.isArray(data['trips']) && data['trips'].length > 0) {
      const unified = 'version' in data || 'exportedAt' in data;
      if (unified && V3_FIELDS.some((f) => f in data)) {
        warnings.push({ code: 'LEGACY_V3_IGNORED_IN_UNIFIED' });
      }
      return ok(
        this.fromTrips(
          unified ? 'unified-export-v4' : 'multitrip-v4',
          data['trips'],
          data['activeTripId'],
          now,
          warnings,
        ),
      );
    }
    if ('selectedCountries' in data || 'pinnedCities' in data || 'tripMeta' in data) {
      // Respaldo de un viaje (l. 11813–11846). Sin id propio no hay traza: es un viaje nuevo.
      const single = {
        ...data,
        id: typeof data['id'] === 'string' && data['id'] ? data['id'] : 'trip_missing_imp',
        tripMeta: isObject(data['tripMeta'])
          ? data['tripMeta']
          : { title: IMPORTED_SINGLE_TITLE, baseCurrency: data['budgetCurrency'] || 'EUR' },
      };
      const trip = normalizeLegacyTrip(single, { now, index: 0, warnings });
      return ok({
        format: 'single-trip-v3',
        trips: [trip],
        activeTripId: trip.id,
        profile: null,
        warnings,
      });
    }
    return err(PORTABILITY_ERRORS.formatUnknown());
  }

  parseStorage(
    snapshot: LegacyStorageSnapshot,
    now: string,
    options: { readonly useOlderFormats?: boolean } = {},
  ): ParsedSource | null {
    const warnings: ImportWarning[] = [];
    const profile = parseLegacyProfile(snapshot[LEGACY_KEYS.profileV1], warnings);
    let parsed: Omit<ParsedSource, 'profile' | 'warnings'> | null = null;

    const v4Raw = snapshot[LEGACY_KEYS.multitripV4];
    const v4 = safeParse(v4Raw);
    // M2: una clave v4 presente pero ilegible (truncada, JSON roto o sin `trips[]`) no se trata como
    // «sin viajes»: el legacy perdería sus datos de vista y caería a v3/v2. Se bloquea y se avisa.
    const v4Unreadable =
      v4Raw !== null && v4Raw !== '' && !(isObject(v4) && Array.isArray(v4['trips']));
    if (v4Unreadable) {
      warnings.push({ code: 'LEGACY_V4_UNREADABLE' });
      if (!options.useOlderFormats) {
        return {
          format: 'multitrip-v4',
          trips: [],
          activeTripId: null,
          profile,
          warnings,
          blocked: 'LEGACY_V4_UNREADABLE',
        };
      }
    }
    if (isObject(v4) && Array.isArray(v4['trips']) && v4['trips'].length > 0) {
      const fromV4 = this.fromTrips('multitrip-v4', v4['trips'], v4['activeTripId'], now, warnings);
      parsed = fromV4;
      if (snapshot[LEGACY_KEYS.savedMapV3] !== null || snapshot[LEGACY_KEYS.savedMapV2] !== null) {
        // ADR-005: v3/v2 solo se migran si v4 no tiene viajes; se avisa de que siguen ahí.
        warnings.push({ code: 'LEGACY_V3_NOT_READ' });
      }
    } else {
      // l. 5693: `getItem(v3) || getItem(v2)`.
      const key =
        snapshot[LEGACY_KEYS.savedMapV3] !== null && snapshot[LEGACY_KEYS.savedMapV3] !== ''
          ? LEGACY_KEYS.savedMapV3
          : LEGACY_KEYS.savedMapV2;
      const leg = safeParse(snapshot[key]);
      if (isObject(leg) && hasData(leg)) {
        const trip = normalizeLegacyTrip(
          {
            id: MIGRATED_TRIP_ID,
            tripMeta: isObject(leg['tripMeta'])
              ? leg['tripMeta']
              : { title: MIGRATED_TRIP_TITLE, baseCurrency: leg['budgetCurrency'] || 'EUR' },
            selectedCountries: leg['selectedCountries'] ?? {},
            pinnedCities: leg['pinnedCities'] ?? [],
            showRoutes: leg['showRoutes'],
            routeConfig: leg['routeConfig'],
            budgetTier: leg['budgetTier'],
            budgetCurrency: leg['budgetCurrency'],
          },
          { now, index: 0, warnings },
        );
        parsed = {
          format: key === LEGACY_KEYS.savedMapV3 ? 'saved-map-v3' : 'saved-map-v2',
          trips: [trip],
          activeTripId: trip.id,
        };
      }
    }
    if (!parsed && !profile && !v4Unreadable) return null;
    return {
      ...(parsed ?? { format: 'multitrip-v4', trips: [], activeTripId: null }),
      profile,
      warnings,
    };
  }

  private fromTrips(
    format: SourceFormat,
    rawTrips: unknown[],
    activeTripId: unknown,
    now: string,
    warnings: ImportWarning[],
  ): Omit<ParsedSource, 'profile' | 'warnings'> & { profile: null; warnings: ImportWarning[] } {
    const trips: PortableTrip[] = [];
    rawTrips.forEach((raw, index) => {
      if (!isObject(raw)) {
        warnings.push({ code: 'INVALID_TRIP_SKIPPED', detail: `trips[${index}]` });
        return;
      }
      trips.push(normalizeLegacyTrip(raw, { now, index, warnings }));
    });
    const active =
      typeof activeTripId === 'string' && trips.some((t) => t.id === activeTripId)
        ? activeTripId
        : (trips[0]?.id ?? null);
    return { format, trips, activeTripId: active, profile: null, warnings };
  }

  /**
   * Volcado de las claves legacy (D-30): se lee con la prioridad de `loadAppStore` (v4 > v3/v2). En un
   * archivo, un v4 ilegible no bloquea: se pasa a v3/v2 con el aviso `LEGACY_V4_UNREADABLE`, porque la
   * vista previa ya muestra qué se va a cargar.
   */
  private parseDump(data: Record<string, unknown>, now: string): Result<ParsedSource, DomainError> {
    if (data['version'] !== LEGACY_DUMP_VERSION) {
      return err(PORTABILITY_ERRORS.versionUnsupported(data['version']));
    }
    const keys = isObject(data['keys']) ? data['keys'] : {};
    const snapshot = Object.fromEntries(
      LEGACY_KEY_ORDER.map((k) => [k, typeof keys[k] === 'string' ? keys[k] : null]),
    ) as LegacyStorageSnapshot;
    const parsed = this.parseStorage(snapshot, now, { useOlderFormats: true });
    if (!parsed || parsed.trips.length === 0) {
      if (parsed?.warnings.some((w) => w.code === 'LEGACY_V4_UNREADABLE')) {
        return err(PORTABILITY_ERRORS.legacyV4Unreadable());
      }
      return err(IMPORT_ERRORS.empty());
    }
    return ok({ ...parsed, format: 'legacy-dump' });
  }

  /**
   * Respaldo nativo v5 o v6: misma validación que el legacy, conservando la traza `legacy`. En v6,
   * además, las secciones nativas `v1` y el original consumido `legacyConsumed` (adenda S05 de ADR-005).
   */
  private parseNative(
    data: Record<string, unknown>,
    now: string,
  ): Result<ParsedSource, DomainError> {
    const version = data['version'];
    if (typeof version !== 'number' || !NATIVE_READABLE_VERSIONS.includes(version)) {
      return err(PORTABILITY_ERRORS.versionUnsupported(version));
    }
    const format = version === 5 ? 'native-v5' : 'native-v6';
    const warnings: ImportWarning[] = [];
    const rawTrips = Array.isArray(data['trips']) ? data['trips'] : [];
    const base = this.fromTrips(format, rawTrips, data['activeTripId'], now, warnings);
    // `fromTrips` se salta los viajes que no son objetos: se emparejan por posición entre los válidos.
    const validRaw = rawTrips.filter(isObject);
    const trips = base.trips.map((trip, i) => {
      const raw = validRaw[i];
      const legacy = parseTrace(raw ? raw['legacy'] : undefined);
      let out: PortableTrip = legacy ? { ...trip, legacy } : trip;
      if (version >= 6 && raw) {
        const v1 = parseNativeSections(raw['v1'], trip.id, warnings);
        const legacyConsumed = parseConsumed(raw, now, i);
        out = {
          ...out,
          ...(v1 ? { v1 } : {}),
          ...(legacyConsumed ? { legacyConsumed } : {}),
        };
      }
      return out;
    });
    // `legacy`, `v1` y `legacyConsumed` son propios del formato nativo: no cuentan como desconocidos.
    const NATIVE_FIELDS = ['legacy', 'v1', 'legacyConsumed'];
    const cleaned = warnings
      .map((w) =>
        w.code === 'UNKNOWN_FIELDS_DROPPED' && w.detail
          ? {
              ...w,
              detail: w.detail
                .split(',')
                .filter((f) => !NATIVE_FIELDS.includes(f))
                .join(','),
            }
          : w,
      )
      .filter((w) => !(w.code === 'UNKNOWN_FIELDS_DROPPED' && w.detail === ''));
    const options = isObject(data['options']) ? data['options'] : {};
    if (options['includePersonalData'] === false) cleaned.push({ code: 'PERSONAL_DATA_ABSENT' });
    return ok({
      format,
      trips,
      activeTripId: base.activeTripId,
      profile: parseNativeProfile(data['profile']),
      warnings: cleaned,
    });
  }
}

function safeParse(raw: string | null): unknown {
  if (raw === null || raw === '') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** l. 5696: solo se migra v3/v2 si hay al menos una parada o un país. */
function hasData(leg: Record<string, unknown>): boolean {
  const pins = leg['pinnedCities'];
  const countries = leg['selectedCountries'];
  return (
    (Array.isArray(pins) && pins.length > 0) ||
    (isObject(countries) && Object.keys(countries).length > 0)
  );
}

/**
 * Original consumido (solo en respaldos locales completos): se normaliza con el mismo ACL que un viaje
 * legacy, sustituyendo su reserva y su agenda por las archivadas, y se queda solo con esas partes.
 */
function parseConsumed(raw: Record<string, unknown>, now: string, index: number) {
  const lc = raw['legacyConsumed'];
  if (!isObject(lc)) return undefined;
  const booking = isObject(lc['booking']) ? lc['booking'] : null;
  const agenda = isObject(lc['agenda']) ? lc['agenda'] : null;
  const payments = Array.isArray(lc['payments']) ? lc['payments'] : null;
  const fund = isObject(lc['fund']) ? lc['fund'] : null;
  if (!booking && !agenda && !payments && !fund) return undefined;
  const rawBooking = isObject(raw['booking']) ? raw['booking'] : {};
  const normalized = normalizeLegacyTrip(
    {
      ...raw,
      booking: {
        ...rawBooking,
        ...(booking ?? {}),
        ...(payments ? { payments } : {}),
        ...(fund ? { fund } : {}),
      },
      agenda: agenda ?? { entries: [], meta: {} },
    },
    { now, index, warnings: [] },
  );
  const b = normalized.booking;
  return {
    ...(booking
      ? {
          booking: {
            approved: b.approved,
            routeApproved: b.routeApproved,
            budgetApproved: b.budgetApproved,
            membersConfirmed: b.membersConfirmed,
            items: b.items,
            checklist: Array.isArray(booking['checklist']) ? b.checklist : [],
          },
        }
      : {}),
    ...(agenda ? { agenda: normalized.agenda } : {}),
    ...(payments && b.payments.length > 0 ? { payments: b.payments } : {}),
    ...(fund ? { fund: b.fund } : {}),
  };
}

function parseTrace(v: unknown): LegacyTrace | null {
  if (!isObject(v) || typeof v['id'] !== 'string') return null;
  const idMap: Record<string, string> = {};
  if (isObject(v['idMap'])) {
    for (const [k, value] of Object.entries(v['idMap'])) {
      if (typeof value === 'string' && !isUnsafeKey(k)) idMap[k] = value;
    }
  }
  return { id: v['id'], idMap };
}

/**
 * Perfil legacy (`getViajero`, l. 14327–14333): se descarta si no tiene nombre. Solo se leen los
 * cuatro campos del perfil (C1); cualquier otro se ignora.
 */
export function parseLegacyProfile(
  raw: string | null,
  warnings: ImportWarning[],
): PortableProfile | null {
  if (raw === null || raw === '') return null;
  const p = safeParse(raw);
  if (!isObject(p) || typeof p['name'] !== 'string' || p['name'].trim() === '') {
    warnings.push({ code: 'PROFILE_INVALID' });
    return null;
  }
  const id = typeof p['id'] === 'string' ? p['id'] : '';
  return {
    id,
    name: p['name'].trim().slice(0, 60),
    createdAt: typeof p['createdAt'] === 'string' ? p['createdAt'] : '',
    seenNotifications: Array.isArray(p['seenNotifications'])
      ? p['seenNotifications'].filter((k): k is string => typeof k === 'string')
      : [],
    ...(id ? { legacyId: id } : {}),
  };
}

function parseNativeProfile(v: unknown): PortableProfile | null {
  if (!isObject(v) || typeof v['id'] !== 'string' || typeof v['name'] !== 'string') return null;
  return {
    id: v['id'],
    name: v['name'],
    createdAt: typeof v['createdAt'] === 'string' ? v['createdAt'] : '',
    seenNotifications: Array.isArray(v['seenNotifications'])
      ? v['seenNotifications'].filter((k): k is string => typeof k === 'string')
      : [],
    ...(typeof v['legacyId'] === 'string' ? { legacyId: v['legacyId'] } : {}),
  };
}

import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import {
  countTrip,
  sumCounts,
  type PortableProfile,
  type PortableTrip,
  type TripCounts,
} from './portable-trip';

/** Formatos que reconoce el ACL (ADR-005, ADR-014, T-Q1). */
export type SourceFormat =
  /** Valor de `serbaros_tracker_multitrip_v4`. */
  | 'multitrip-v4'
  /** Valor de `geotracker_saved_map_v3`. */
  | 'saved-map-v3'
  /** Valor de `geotracker_saved_map_v2`. */
  | 'saved-map-v2'
  /** Archivo de `#btn-export-json` (v4 + 5 campos del viaje activo, D1c). */
  | 'unified-export-v4'
  /** Respaldo de un viaje (superconjunto de v3, l. 11813). */
  | 'single-trip-v3'
  /** Respaldo nativo de Traveler V1 (modelo v4 normalizado). */
  | 'native-v5'
  /** Respaldo nativo con las secciones de reservas y agenda de V1 (adenda S05 de ADR-005). */
  | 'native-v6'
  /** Volcado completo de las claves legacy de `localStorage` (D-30). */
  | 'legacy-dump';

/**
 * Aviso del ACL o del plan. `code` es estable (lo traduce la UI); `tripId` es el id **de origen**
 * del viaje afectado; `detail` es para depurar y nunca contiene PII (solo ids, claves y recuentos).
 */
export interface ImportWarning {
  readonly code: ImportWarningCode;
  readonly tripId?: string;
  readonly detail?: string;
}

export type ImportWarningCode =
  | 'UNKNOWN_FIELDS_DROPPED'
  | 'VALUE_DEFAULTED'
  | 'ROUTES_TRUNCATED'
  | 'ROUTES_MISSING'
  | 'AGENDA_ROUTE_INVALID'
  | 'MISSING_ID_GENERATED'
  | 'V30_ORIGINS_MIGRATED'
  | 'ORPHAN_REFERENCE'
  | 'AMBIGUOUS_STOP_NAME'
  | 'AMOUNT_ROUNDED'
  | 'STOP_NOT_FOUND'
  | 'ATTACHMENT_DROPPED'
  | 'INVALID_RECORD_SKIPPED'
  | 'URL_DROPPED'
  | 'INVALID_TRIP_SKIPPED'
  | 'STOP_WITHOUT_COORDINATES'
  | 'LEGACY_V3_IGNORED_IN_UNIFIED'
  | 'LEGACY_V3_NOT_READ'
  | 'LEGACY_V4_UNREADABLE'
  | 'UNSAFE_KEY_DROPPED'
  | 'PROFILE_INVALID'
  | 'PROFILE_KEPT_V1'
  | 'POSSIBLE_DUPLICATE_TITLE'
  | 'ALREADY_IMPORTED'
  | 'PERSONAL_DATA_ABSENT';

/** Lo que el ACL ha leído de una fuente, ya normalizado y validado. */
export interface ParsedSource {
  readonly format: SourceFormat;
  readonly trips: readonly PortableTrip[];
  /** Id de origen del viaje activo, si la fuente lo trae. */
  readonly activeTripId: string | null;
  readonly profile: PortableProfile | null;
  readonly warnings: readonly ImportWarning[];
  /**
   * La fuente no se puede migrar sin una decisión del usuario: hoy, que la clave v4 exista pero sea
   * ilegible (M2 de la segunda opinión de S03). No se cae a v3/v2 en silencio.
   */
  readonly blocked?: 'LEGACY_V4_UNREADABLE';
}

/** Viaje ya guardado en V1, tal como lo necesita el plan para detectar conflictos. */
export interface ExistingTripSummary {
  readonly id: string;
  readonly legacyId: string | null;
  readonly title: string;
}

export interface TripConflict {
  /** `id`: el id del archivo coincide con un viaje V1; `legacyId`: ya se importó o migró ese viaje. */
  readonly by: 'id' | 'legacyId';
  readonly existingTripId: string;
}

export interface ImportCandidate {
  /** Id del viaje en la fuente (legacy `trip_…` o UUID de un respaldo v5). */
  readonly sourceId: string;
  readonly title: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly counts: TripCounts;
  readonly conflict: TripConflict | null;
  /** Viajes V1 con el mismo título: solo es una pista, **nunca** una clave (ADR-014). */
  readonly sameTitleAs: readonly string[];
}

/** Vista previa de una importación o migración (ADR-014 §6, hexagonal §8.1). */
export interface ImportPlan {
  readonly format: SourceFormat;
  readonly candidates: readonly ImportCandidate[];
  readonly totals: TripCounts;
  readonly warnings: readonly ImportWarning[];
  /** ¿Algún viaje del archivo coincide por id con uno guardado? Habilita la estrategia (b). */
  readonly hasConflicts: boolean;
  readonly existingTrips: number;
  readonly parsed: ParsedSource;
}

/**
 * Estrategias de ADR-014: (a) copia con IDs nuevos (por defecto); (b) reemplazar los viajes que
 * coinciden por id, elegidos uno a uno; (c) reemplazar todo, solo con confirmación explícita.
 * (b) y (c) hacen **siempre** antes un snapshot en `backups`.
 */
export type ImportStrategy =
  | { readonly kind: 'copy'; readonly only?: readonly string[] }
  | { readonly kind: 'replace-matching'; readonly sourceIds: readonly string[] }
  | { readonly kind: 'replace-all'; readonly confirmed: boolean };

export const DEFAULT_STRATEGY: ImportStrategy = { kind: 'copy' };

/** Marca de los ids que genera el ACL cuando faltan: no identifican nada y no cuentan como traza. */
export const GENERATED_ID_MARK = '_missing_';

/** Id legacy (o de origen) que identifica al viaje entre importaciones, o `null`. */
export function traceId(trip: PortableTrip): string | null {
  const id = trip.legacy?.id ?? trip.id;
  return id !== '' && !id.includes(GENERATED_ID_MARK) ? id : null;
}

const normalizeTitle = (title: string) => title.trim().toLowerCase();

export function buildImportPlan(
  parsed: ParsedSource,
  existing: readonly ExistingTripSummary[],
): ImportPlan {
  const warnings: ImportWarning[] = [...parsed.warnings];
  const candidates = parsed.trips.map((trip): ImportCandidate => {
    const legacyId = traceId(trip);
    const byId = existing.find((e) => e.id === trip.id);
    const byLegacy = legacyId ? existing.find((e) => e.legacyId === legacyId) : undefined;
    const conflict: TripConflict | null = byId
      ? { by: 'id', existingTripId: byId.id }
      : byLegacy
        ? { by: 'legacyId', existingTripId: byLegacy.id }
        : null;
    const sameTitleAs = existing
      .filter((e) => normalizeTitle(e.title) === normalizeTitle(trip.tripMeta.title))
      .map((e) => e.id);
    if (sameTitleAs.length > 0 && !conflict) {
      warnings.push({ code: 'POSSIBLE_DUPLICATE_TITLE', tripId: trip.id });
    }
    if (conflict?.by === 'legacyId') warnings.push({ code: 'ALREADY_IMPORTED', tripId: trip.id });
    return {
      sourceId: trip.id,
      title: trip.tripMeta.title,
      startDate: trip.tripMeta.startDate,
      endDate: trip.tripMeta.endDate,
      counts: countTrip(trip),
      conflict,
      sameTitleAs,
    };
  });
  return {
    format: parsed.format,
    candidates,
    totals: sumCounts(candidates.map((c) => c.counts)),
    warnings,
    hasConflicts: candidates.some((c) => c.conflict !== null),
    existingTrips: existing.length,
    parsed,
  };
}

/** Cambios que pide una estrategia, en términos de viajes de origen e ids V1. */
export interface ImportResolution {
  /** Viajes que se escriben como copia, con IDs nuevos. */
  readonly copies: readonly PortableTrip[];
  /** Viajes que reemplazan a uno V1 conservando su id. */
  readonly replacements: readonly { readonly trip: PortableTrip; readonly targetId: string }[];
  /** Viajes V1 que se borran (solo en «reemplazar todo»). */
  readonly deletions: readonly string[];
  /** ¿Exige snapshot previo? Siempre que se reemplaza o se borra algo (ADR-014). */
  readonly requiresBackup: boolean;
}

export const IMPORT_ERRORS = {
  empty: () => domainError('IMPORT_NOTHING_TO_IMPORT', 'El archivo no contiene viajes'),
  notConfirmed: () =>
    domainError('IMPORT_REPLACE_NOT_CONFIRMED', 'Reemplazar todo exige confirmación explícita'),
  notMatching: (id: string) =>
    domainError('IMPORT_NOT_A_CONFLICT', `El viaje ${id} no coincide por id con ninguno guardado`),
  unknownTrip: (id: string) =>
    domainError('IMPORT_UNKNOWN_TRIP', `El viaje ${id} no está en el archivo`),
};

/** Traduce la estrategia elegida a cambios concretos y valida sus precondiciones. */
export function resolveStrategy(
  plan: ImportPlan,
  strategy: ImportStrategy,
  existing: readonly ExistingTripSummary[],
): Result<ImportResolution, DomainError> {
  const trips = plan.parsed.trips;
  if (trips.length === 0) return err(IMPORT_ERRORS.empty());
  switch (strategy.kind) {
    case 'copy': {
      const only = strategy.only;
      if (only) {
        const missing = only.find((id) => !trips.some((t) => t.id === id));
        if (missing) return err(IMPORT_ERRORS.unknownTrip(missing));
      }
      const copies = only ? trips.filter((t) => only.includes(t.id)) : trips;
      if (copies.length === 0) return err(IMPORT_ERRORS.empty());
      return ok({ copies, replacements: [], deletions: [], requiresBackup: false });
    }
    case 'replace-matching': {
      const replacements: { trip: PortableTrip; targetId: string }[] = [];
      for (const id of strategy.sourceIds) {
        const candidate = plan.candidates.find((c) => c.sourceId === id);
        if (!candidate) return err(IMPORT_ERRORS.unknownTrip(id));
        if (!candidate.conflict) return err(IMPORT_ERRORS.notMatching(id));
        replacements.push({
          trip: trips.find((t) => t.id === id)!,
          targetId: candidate.conflict.existingTripId,
        });
      }
      if (replacements.length === 0) return err(IMPORT_ERRORS.empty());
      // Los que no se eligen para reemplazar se importan como copia: nada se pierde ni se pisa.
      const copies = trips.filter((t) => !strategy.sourceIds.includes(t.id));
      return ok({ copies, replacements, deletions: [], requiresBackup: true });
    }
    case 'replace-all': {
      if (!strategy.confirmed) return err(IMPORT_ERRORS.notConfirmed());
      return ok({
        copies: trips,
        replacements: [],
        deletions: existing.map((e) => e.id),
        requiresBackup: true,
      });
    }
  }
}

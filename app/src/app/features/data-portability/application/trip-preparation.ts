import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import { isUuid } from '@/shared/kernel/domain/id';
import {
  buildNativeBackup,
  DEFAULT_EXPORT_OPTIONS,
  NATIVE_FORMAT,
  NATIVE_VERSION,
} from '../domain/backup-format';
import { backupsToPrune } from '../domain/backup-retention';
import { collectIdKeys, remapTrip, uuidFromDigest, type IdKey } from '../domain/id-remap';
import type { ImportWarning } from '../domain/import-plan';
import { nativeIds, remapUuids } from '../domain/native-sections';
import type { PortableProfile, PortableTrip } from '../domain/portable-trip';
import type { BackupReason, BackupStore } from './backup-store';
import type { Hasher } from './hasher';
import type { ProfileGateway } from './profile-gateway';
import type { TripDataGateway } from './trip-data-gateway';

/**
 * Cómo se asignan los UUID nuevos (ADR-019): `IdGenerator`. Lo usa «importar como copia» (ADR-014):
 * cada copia es un viaje nuevo. La migración determinista desde localStorage salió del flujo con D-30
 * (migración manual por importación).
 */
export interface IdMode {
  readonly kind: 'fresh';
  readonly ids: IdGenerator;
}

export const PROFILE_NAMESPACE = 'serbaros-traveler:profile:v1';

/** UUID determinista de un perfil legacy `vjr_…` (D-24). */
export async function profileUuid(hasher: Hasher, legacyId: string): Promise<string> {
  return uuidFromDigest(await hasher.sha256(`${PROFILE_NAMESPACE}:${legacyId}`));
}

/**
 * Traductor de `viajeroId` (D-24, O1): un UUID se conserva; el id legacy del perfil de este
 * dispositivo va al perfil V1 vigente (o al que crea la migración); cualquier otro `vjr_…` recibe
 * su UUID determinista, sin vincularse a nadie del dispositivo.
 */
export async function buildViajeroLinker(
  trips: readonly PortableTrip[],
  hasher: Hasher,
  link: { readonly legacyProfileId: string | null; readonly profileId: string | null },
): Promise<(legacyId: string) => string | null> {
  const map = new Map<string, string>();
  const ids = new Set(trips.flatMap((t) => t.tripMeta.travelers.map((m) => m.viajeroId)));
  for (const id of ids) {
    if (id === '') continue;
    if (isUuid(id)) map.set(id, id);
    else if (id === link.legacyProfileId && link.profileId) map.set(id, link.profileId);
    else map.set(id, await profileUuid(hasher, id));
  }
  return (id) => map.get(id) ?? null;
}

export interface PreparedTrips {
  readonly trips: readonly PortableTrip[];
  /** `id nuevo → id de origen` de todos los viajes (incluye el propio viaje). */
  readonly idMap: Readonly<Record<string, string>>;
  readonly warnings: readonly ImportWarning[];
}

/** Asigna UUID nuevos a cada viaje y reescribe sus referencias (`remapTrip`). */
export async function prepareTrips(
  trips: readonly PortableTrip[],
  mode: IdMode,
  viajeroIds: (legacyId: string) => string | null,
): Promise<PreparedTrips> {
  const out: PortableTrip[] = [];
  const idMap: Record<string, string> = {};
  const warnings: ImportWarning[] = [];
  for (const trip of trips) {
    const keys = collectIdKeys(trip);
    const ids = new Map<IdKey, string>();
    for (const key of keys) {
      ids.set(key, mode.ids.next());
    }
    const result = remapTrip(trip, ids, viajeroIds);
    out.push(withRemappedNative(trip, result.trip, result.idMap, mode.ids));
    Object.assign(idMap, result.idMap);
    warnings.push(...result.warnings);
  }
  return { trips: out, idMap, warnings };
}

/**
 * Secciones nativas (`v1`) y original consumido de una copia (adenda S05 de ADR-005): los ids que ya
 * remapeó `remapTrip` (rutas, paradas, integrantes, el propio viaje) se reutilizan; los que solo existen
 * aquí (partidas, entradas, archivos, registros) reciben UUID nuevos. El mismo id siempre da el mismo.
 * Un UUID que no identifica nada del viaje (en una URL o una nota) no se toca.
 */
function withRemappedNative(
  source: PortableTrip,
  remapped: PortableTrip,
  idMap: Readonly<Record<string, string>>,
  ids: IdGenerator,
): PortableTrip {
  if (!source.v1 && !source.legacyConsumed) return remapped;
  const known = new Map<string, string>();
  for (const [next, original] of Object.entries(idMap)) {
    if (isUuid(original)) known.set(original.toLowerCase(), next);
  }
  const before = new Set(known.keys());
  const fresh = () => ids.next();
  // Ids propios de la sección y los de la traza legacy (también identifican algo del viaje).
  const own = nativeIds(source.v1, source.legacyConsumed);
  for (const id of Object.keys(source.legacy?.idMap ?? {})) own.add(id.toLowerCase());
  const v1 = source.v1 ? remapUuids(source.v1, known, fresh, own) : undefined;
  const legacyConsumed = source.legacyConsumed
    ? remapUuids(source.legacyConsumed, known, fresh, own)
    : undefined;
  // La traza legacy también sigue a los ids nuevos de lo consumido (`legacyId` de partidas y entradas).
  const prior = source.legacy?.idMap ?? {};
  const traced: Record<string, string> = { ...(remapped.legacy?.idMap ?? {}) };
  for (const [original, next] of known) {
    const legacyId = prior[original];
    if (!before.has(original) && legacyId !== undefined) traced[next] = legacyId;
  }
  return {
    ...remapped,
    ...(remapped.legacy ? { legacy: { ...remapped.legacy, idMap: traced } } : {}),
    ...(v1 ? { v1 } : {}),
    ...(legacyConsumed ? { legacyConsumed } : {}),
  };
}

/** Viaje que conserva el id V1 de otro (estrategia «reemplazar coincidentes», ADR-014 (b)). */
export function withTripId(trip: PortableTrip, id: string): PortableTrip {
  return { ...trip, id };
}

/**
 * Guarda un snapshot **completo** (con PII y adjuntos: es una copia local) del estado V1 actual
 * en `BackupStore` y devuelve su id (ADR-014: siempre antes de reemplazar; ADR-005: antes de migrar).
 */
export async function snapshotCurrentData(deps: {
  readonly gateway: TripDataGateway;
  readonly profiles: ProfileGateway;
  readonly backups: BackupStore;
  readonly hasher: Hasher;
  readonly id: string;
  readonly now: string;
  readonly reason: BackupReason;
}): Promise<string> {
  const trips = await deps.gateway.exportAll();
  const profile: PortableProfile | null = await deps.profiles.current();
  const { backup } = buildNativeBackup({
    exportedAt: deps.now,
    activeTripId: trips[0]?.id ?? null,
    options: { ...DEFAULT_EXPORT_OPTIONS, includePersonalData: true, includeAttachments: true },
    profile,
    trips,
  });
  const payload = JSON.stringify(backup);
  await deps.backups.save({
    id: deps.id,
    createdAt: deps.now,
    reason: deps.reason,
    checksum: await deps.hasher.sha256(payload),
    sizeBytes: utf8Length(payload),
    format: `${NATIVE_FORMAT}/${NATIVE_VERSION}`,
    label: `${trips.length} ${trips.length === 1 ? 'viaje' : 'viajes'}`,
    payload,
  });
  // m8: tras guardar, se podan los más antiguos del mismo motivo por encima de la retención.
  const all = await deps.backups.list();
  for (const id of backupsToPrune(all)) if (id !== deps.id) await deps.backups.delete(id);
  return deps.id;
}

/** Bytes UTF-8 de un texto, sin `TextEncoder` (application no usa globales del navegador). */
export function utf8Length(text: string): number {
  let bytes = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import { isUuid } from '@/shared/kernel/domain/id';
import {
  buildNativeBackup,
  DEFAULT_EXPORT_OPTIONS,
  NATIVE_FORMAT,
  NATIVE_VERSION,
} from '../domain/backup-format';
import type { LegacySourceSnapshot } from '../domain/backup-format';
import { backupsToPrune } from '../domain/backup-retention';
import { collectIdKeys, remapTrip, uuidFromDigest, type IdKey } from '../domain/id-remap';
import type { ImportWarning } from '../domain/import-plan';
import type { PortableProfile, PortableTrip } from '../domain/portable-trip';
import type { BackupReason, BackupStore } from './backup-store';
import type { Hasher } from './hasher';
import type { ProfileGateway } from './profile-gateway';
import type { TripDataGateway } from './trip-data-gateway';

/**
 * Cómo se asignan los UUID nuevos (ADR-019):
 * - `deterministic`: UUID v8 de SHA-256(`namespace` + id de origen + clave). Lo usa la migración,
 *   para que repetirla dé los mismos ids (idempotencia) y el remapeo `vjr_… → UUID` sea estable (D-24).
 * - `fresh`: `IdGenerator`. Lo usa «importar como copia» (ADR-014): cada copia es un viaje nuevo.
 */
export type IdMode =
  | { readonly kind: 'deterministic'; readonly namespace: string; readonly hasher: Hasher }
  | { readonly kind: 'fresh'; readonly ids: IdGenerator };

export const MIGRATION_NAMESPACE = 'serbaros-traveler:migration:v1';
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
      ids.set(
        key,
        mode.kind === 'fresh'
          ? mode.ids.next()
          : uuidFromDigest(await mode.hasher.sha256(`${mode.namespace}:${trip.id}:${key}`)),
      );
    }
    const result = remapTrip(trip, ids, viajeroIds);
    out.push(result.trip);
    Object.assign(idMap, result.idMap);
    warnings.push(...result.warnings);
  }
  return { trips: out, idMap, warnings };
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
  readonly legacySources?: readonly LegacySourceSnapshot[];
}): Promise<string> {
  const trips = await deps.gateway.exportAll();
  const profile: PortableProfile | null = await deps.profiles.current();
  const { backup } = buildNativeBackup({
    exportedAt: deps.now,
    activeTripId: trips[0]?.id ?? null,
    options: { ...DEFAULT_EXPORT_OPTIONS, includePersonalData: true, includeAttachments: true },
    profile,
    trips,
    ...(deps.legacySources ? { legacySources: deps.legacySources } : {}),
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

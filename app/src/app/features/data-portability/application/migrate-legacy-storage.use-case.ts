import type { Clock } from '@/shared/kernel/application/clock';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { parseInstant } from '@/shared/kernel/domain/time';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import type { LegacySourceSnapshot } from '../domain/backup-format';
import {
  buildImportPlan,
  type ImportPlan,
  type ImportWarning,
  type ParsedSource,
} from '../domain/import-plan';
import { countTrip, sumCounts, type PortableProfile } from '../domain/portable-trip';
import type { BackupStore } from './backup-store';
import { PORTABILITY_ERRORS } from './data-portability-errors';
import type { Hasher } from './hasher';
import type { LegacyFormatReader } from './legacy-format-reader';
import {
  LEGACY_KEYS,
  LEGACY_KEY_ORDER,
  type LegacyStorageReader,
  type LegacyStorageSnapshot,
} from './legacy-storage-reader';
import type { MigrationLog, MigrationRecord } from './migration-log';
import type { ProfileGateway } from './profile-gateway';
import type { TripChanges, TripDataGateway } from './trip-data-gateway';
import {
  buildViajeroLinker,
  MIGRATION_NAMESPACE,
  prepareTrips,
  profileUuid,
  snapshotCurrentData,
} from './trip-preparation';
import { verifyApplied } from './verify-applied';

export const MIGRATION_SOURCE = 'localStorage';

/**
 * Claves que entran en el checksum. El tema queda fuera: sigue en `localStorage` con la misma clave
 * (ADR-005) y V1 la escribe al cambiarlo, así que no debe disparar otra migración.
 */
const CHECKSUM_KEYS = LEGACY_KEY_ORDER.filter((k) => k !== LEGACY_KEYS.themeV1);

export type MigrationPreview =
  | { readonly status: 'nothing-to-migrate' }
  | { readonly status: 'already-migrated'; readonly record: MigrationRecord }
  /**
   * M2: la clave v4 existe pero es ilegible. No se migra nada hasta que el usuario elija leer v3/v2
   * (`useOlderFormats`); el snapshot crudo de v4 se guardará igualmente en el respaldo previo.
   */
  | {
      readonly status: 'blocked';
      readonly reason: 'LEGACY_V4_UNREADABLE';
      /** ¿Hay v3/v2 que se podrían migrar si el usuario lo elige? */
      readonly olderAvailable: boolean;
    }
  | {
      readonly status: 'pending';
      readonly checksum: string;
      readonly plan: ImportPlan;
      readonly profile: ProfilePlan;
      /** Ya hubo una migración anterior con otro contenido: los viajes ya migrados no se repiten. */
      readonly previouslyMigrated: boolean;
    };

export interface MigrationOptions {
  /** El usuario elige migrar v3/v2 aunque la clave v4 exista y sea ilegible (M2). */
  readonly useOlderFormats?: boolean;
}

/** Qué pasará con el perfil legacy (D-24). */
export type ProfilePlan =
  | { readonly action: 'none' }
  | { readonly action: 'create'; readonly id: string }
  | { readonly action: 'keep-v1'; readonly id: string };

export interface MigrationOutcome {
  readonly record: MigrationRecord;
  readonly migratedTrips: number;
  /** Viajes que ya estaban en V1 (por `legacyId`): no se duplican ni se sobrescriben. */
  readonly skippedTrips: number;
  readonly profile: ProfilePlan;
  readonly warnings: readonly ImportWarning[];
}

/**
 * `MigrateLegacyStorage` (TV1-022, TV1-023; ADR-005, hexagonal §8.1).
 *
 * Es una **copia**: lee las claves legacy en solo lectura, calcula su checksum, guarda un snapshot
 * restaurable (estado V1 actual + valor crudo de cada clave), migra con UUID deterministas y registra
 * `MigrationRecord`. Es idempotente:
 * - misma fuente (mismo checksum) → `already-migrated`, sin escribir nada;
 * - fuente cambiada → solo entran los viajes que no estaban (por `legacyId`): nunca se duplica ni se
 *   pisa lo que el usuario ya editó en V1.
 * Las claves legacy no se tocan nunca (D-26). El tema no se migra: V1 usa la misma clave (ADR-005).
 */
export class MigrateLegacyStorage {
  constructor(
    private readonly storage: LegacyStorageReader,
    private readonly reader: LegacyFormatReader,
    private readonly hasher: Hasher,
    private readonly backups: BackupStore,
    private readonly log: MigrationLog,
    private readonly gateway: TripDataGateway,
    private readonly profiles: ProfileGateway,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async preview(options: MigrationOptions = {}): Promise<Result<MigrationPreview, DomainError>> {
    try {
      const read = await this.read(options);
      if (read.status !== 'pending') return ok(read);
      return ok({
        status: 'pending',
        checksum: read.checksum,
        plan: read.plan,
        profile: read.profile,
        previouslyMigrated: read.previouslyMigrated,
      });
    } catch (cause) {
      return err(PORTABILITY_ERRORS.storageUnavailable(cause));
    }
  }

  async execute(
    options: MigrationOptions = {},
  ): Promise<Result<MigrationOutcome | MigrationPreview, DomainError>> {
    let read: Awaited<ReturnType<MigrateLegacyStorage['read']>>;
    try {
      read = await this.read(options);
    } catch (cause) {
      return err(PORTABILITY_ERRORS.storageUnavailable(cause));
    }
    if (read.status !== 'pending') return ok(read);
    const now = this.clock.now();

    // 1. Snapshot previo restaurable: estado V1 + valor crudo de cada clave legacy (ADR-005 §3).
    let backupId: string;
    try {
      backupId = await snapshotCurrentData({
        gateway: this.gateway,
        profiles: this.profiles,
        backups: this.backups,
        hasher: this.hasher,
        id: this.ids.next(),
        now,
        reason: 'pre-migration',
        legacySources: read.sources,
      });
    } catch (cause) {
      return err(PORTABILITY_ERRORS.backupFailed(cause));
    }

    const warnings: ImportWarning[] = [...read.plan.warnings];
    const idMap: Record<string, string> = {};
    const legacyProfile = read.parsed.profile;

    // 2. Perfil (D-24): se crea con UUID determinista solo si no hay perfil V1.
    const profileId: string | null = read.profile.action === 'none' ? null : read.profile.id;
    const pending = read.plan.candidates.filter((c) => c.conflict === null);
    const toMigrate = read.parsed.trips.filter((t) => pending.some((c) => c.sourceId === t.id));
    let prepared;
    try {
      const linker = await buildViajeroLinker(toMigrate, this.hasher, {
        legacyProfileId: legacyProfile?.legacyId ?? null,
        profileId,
      });
      prepared = await prepareTrips(
        toMigrate,
        { kind: 'deterministic', namespace: MIGRATION_NAMESPACE, hasher: this.hasher },
        linker,
      );
    } catch (cause) {
      return err(PORTABILITY_ERRORS.storageUnavailable(cause));
    }
    Object.assign(idMap, prepared.idMap);
    warnings.push(...prepared.warnings);

    // Ajuste a las invariantes de V1 (importes, paradas por nombre → StopId…), sin escribir.
    let conformed;
    try {
      conformed = await this.gateway.conform(prepared.trips);
    } catch (cause) {
      return err(PORTABILITY_ERRORS.storageUnavailable(cause));
    }
    warnings.push(...conformed.warnings);

    let profileChange: TripChanges['profile'];
    if (read.profile.action === 'create' && legacyProfile) {
      profileChange = {
        mode: 'create-if-absent',
        profile: toV1Profile(legacyProfile, read.profile.id, now, tripIdRenames(prepared.idMap)),
      };
    } else if (read.profile.action === 'keep-v1') {
      warnings.push({ code: 'PROFILE_KEPT_V1' });
    }
    if (legacyProfile?.legacyId && profileId) idMap[profileId] = legacyProfile.legacyId;

    // 3. Viajes + `MigrationRecord` en una sola transacción: o queda todo, o nada (hexagonal §8.1 p. 7).
    //    A partir de aquí, la misma fuente ya no se vuelve a migrar.
    const counts = sumCounts(conformed.trips.map(countTrip));
    const record: MigrationRecord = {
      id: this.ids.next(),
      sourceKey: MIGRATION_SOURCE,
      checksum: read.checksum,
      appliedAt: now,
      backupId,
      counts: {
        ...counts,
        trips: conformed.trips.length,
        skippedTrips: read.plan.candidates.length - pending.length,
        profile: read.profile.action === 'create' ? 1 : 0,
      },
      idMap,
    };
    const changes: TripChanges = {
      put: conformed.trips,
      delete: [],
      migration: record,
      ...(profileChange ? { profile: profileChange } : {}),
    };
    try {
      await this.gateway.apply(changes);
    } catch (cause) {
      return err(PORTABILITY_ERRORS.writeFailed(cause));
    }
    const verified = await verifyApplied(this.gateway, changes);
    if (!verified.ok) return verified;
    if (profileChange) {
      // Otra pestaña pudo crear un perfil entretanto: se conserva (D-24) y se avisa.
      const current = await this.profiles.current();
      if (current && current.id !== profileChange.profile.id) {
        warnings.push({ code: 'PROFILE_KEPT_V1' });
      }
    }
    return ok({
      record,
      migratedTrips: conformed.trips.length,
      skippedTrips: read.plan.candidates.length - pending.length,
      profile: read.profile,
      warnings,
    });
  }

  private async read(options: MigrationOptions) {
    const snapshot = await this.storage.read();
    const checksum = await this.checksum(snapshot, options);
    const done = await this.log.find(MIGRATION_SOURCE, checksum);
    if (done) return { status: 'already-migrated' as const, record: done };
    const parsed = this.reader.parseStorage(snapshot, this.clock.now(), options);
    if (!parsed) return { status: 'nothing-to-migrate' as const };
    if (parsed.blocked) {
      // Si el usuario ya eligió migrar v3/v2 sobre este mismo v4 ilegible, no se vuelve a bloquear.
      const chosen = await this.log.find(
        MIGRATION_SOURCE,
        await this.checksum(snapshot, { useOlderFormats: true }),
      );
      if (chosen) return { status: 'already-migrated' as const, record: chosen };
      const older = [LEGACY_KEYS.savedMapV3, LEGACY_KEYS.savedMapV2].some(
        (k) => snapshot[k] !== null && snapshot[k] !== '',
      );
      return { status: 'blocked' as const, reason: parsed.blocked, olderAvailable: older };
    }
    const plan = buildImportPlan(parsed, await this.gateway.list());
    const profile = await this.profilePlan(parsed);
    if (parsed.trips.length === 0 && profile.action !== 'create') {
      return { status: 'nothing-to-migrate' as const };
    }
    const sources: LegacySourceSnapshot[] = [];
    for (const key of LEGACY_KEY_ORDER) {
      const raw = snapshot[key];
      if (raw !== null) sources.push({ key, checksum: await this.hasher.sha256(raw), raw });
    }
    return {
      status: 'pending' as const,
      checksum,
      parsed,
      plan,
      profile,
      sources,
      previouslyMigrated: (await this.log.latest()) !== null,
    };
  }

  private async profilePlan(parsed: ParsedSource): Promise<ProfilePlan> {
    const current = await this.profiles.current();
    if (current) return { action: 'keep-v1', id: current.id };
    const legacy = parsed.profile;
    if (!legacy?.legacyId) return { action: 'none' };
    return { action: 'create', id: await profileUuid(this.hasher, legacy.legacyId) };
  }

  /** La elección de leer v3/v2 sobre un v4 ilegible forma parte de la identidad de la migración. */
  private async checksum(
    snapshot: LegacyStorageSnapshot,
    options: MigrationOptions,
  ): Promise<string> {
    const entries: unknown[] = CHECKSUM_KEYS.map((k) => [k, snapshot[k]]);
    if (options.useOlderFormats) entries.push(['useOlderFormats', true]);
    return this.hasher.sha256(JSON.stringify(entries));
  }
}

/** `id legacy de viaje → UUID nuevo`, para las claves de `seenNotifications` (O1). */
function tripIdRenames(idMap: Readonly<Record<string, string>>): Map<string, string> {
  const renames = new Map<string, string>();
  for (const [next, legacy] of Object.entries(idMap)) {
    if (legacy.startsWith('trip_')) renames.set(legacy, next);
  }
  return renames;
}

/**
 * Perfil V1 a partir del legacy (TV1-023, C1): solo id, nombre, alta y notificaciones vistas.
 * Las claves de notificación llevan el id del viaje (`start_<tripId>_…`): se traducen al UUID nuevo
 * para que no reaparezcan como nuevas (O1).
 */
function toV1Profile(
  legacy: PortableProfile,
  id: string,
  now: string,
  renames: ReadonlyMap<string, string>,
): PortableProfile {
  const seen = legacy.seenNotifications.map((key) => {
    for (const [old, next] of renames) {
      if (key.includes(`_${old}_`)) return key.replace(`_${old}_`, `_${next}_`);
    }
    return key;
  });
  return {
    id,
    name: legacy.name,
    createdAt: parseInstant(legacy.createdAt) ?? now,
    seenNotifications: seen,
    ...(legacy.legacyId ? { legacyId: legacy.legacyId } : {}),
  };
}

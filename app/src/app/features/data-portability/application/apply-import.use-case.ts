import type { Clock } from '@/shared/kernel/application/clock';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import {
  resolveStrategy,
  type ImportPlan,
  type ImportStrategy,
  type ImportWarning,
} from '../domain/import-plan';
import type { BackupStore } from './backup-store';
import { PORTABILITY_ERRORS } from './data-portability-errors';
import type { Hasher } from './hasher';
import { LEGACY_KEYS, type LegacyStorageReader } from './legacy-storage-reader';
import type { ProfileGateway } from './profile-gateway';
import type { TripDataGateway } from './trip-data-gateway';
import {
  buildViajeroLinker,
  prepareTrips,
  snapshotCurrentData,
  withTripId,
} from './trip-preparation';
import { verifyApplied } from './verify-applied';

export interface ImportSummary {
  /** Ids V1 de los viajes escritos (copias y reemplazos). */
  readonly written: readonly string[];
  readonly replaced: number;
  readonly deleted: number;
  /** Snapshot previo, si la estrategia reemplazaba o borraba algo (ADR-014). */
  readonly backupId: string | null;
  readonly warnings: readonly ImportWarning[];
}

/**
 * `ApplyImport` (ADR-014): aplica la estrategia elegida sobre una vista previa.
 * - Copia: IDs nuevos, nada existente se toca (corrige «sobrescribir por título»).
 * - Reemplazar coincidentes / reemplazar todo: **siempre** con snapshot previo en `BackupStore`;
 *   si no se puede guardar, no se escribe nada.
 * Todo se escribe en una sola transacción (`TripDataGateway.apply`) y se verifica después.
 */
export class ApplyImport {
  constructor(
    private readonly gateway: TripDataGateway,
    private readonly profiles: ProfileGateway,
    private readonly backups: BackupStore,
    private readonly legacyStorage: LegacyStorageReader,
    private readonly hasher: Hasher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    plan: ImportPlan,
    strategy: ImportStrategy,
  ): Promise<Result<ImportSummary, DomainError>> {
    let existing;
    try {
      existing = await this.gateway.list();
    } catch (cause) {
      return err(PORTABILITY_ERRORS.storageUnavailable(cause));
    }
    const resolution = resolveStrategy(plan, strategy, existing);
    if (!resolution.ok) return resolution;
    const { copies, replacements, deletions, requiresBackup } = resolution.value;

    let backupId: string | null = null;
    if (requiresBackup) {
      try {
        backupId = await snapshotCurrentData({
          gateway: this.gateway,
          profiles: this.profiles,
          backups: this.backups,
          hasher: this.hasher,
          id: this.ids.next(),
          now: this.clock.now(),
          reason: 'pre-import',
        });
      } catch (cause) {
        return err(PORTABILITY_ERRORS.backupFailed(cause));
      }
    }

    let prepared;
    try {
      const profile = await this.profiles.current();
      const legacy = await this.legacyStorage.read();
      const linker = await buildViajeroLinker(
        [...copies, ...replacements.map((r) => r.trip)],
        this.hasher,
        {
          legacyProfileId: legacyProfileId(legacy[LEGACY_KEYS.profileV1]),
          profileId: profile?.id ?? null,
        },
      );
      const fresh = { kind: 'fresh', ids: this.ids } as const;
      const copied = await prepareTrips(copies, fresh, linker);
      const replacing = await prepareTrips(
        replacements.map((r) => r.trip),
        fresh,
        linker,
      );
      prepared = {
        put: [
          ...copied.trips,
          ...replacing.trips.map((t, i) => withTripId(t, replacements[i]!.targetId)),
        ],
        warnings: [...copied.warnings, ...replacing.warnings],
      };
    } catch (cause) {
      return err(PORTABILITY_ERRORS.storageUnavailable(cause));
    }

    let conformed;
    try {
      conformed = await this.gateway.conform(prepared.put);
    } catch (cause) {
      return err(PORTABILITY_ERRORS.storageUnavailable(cause));
    }
    const changes = { put: conformed.trips, delete: deletions };
    try {
      await this.gateway.apply(changes);
    } catch (cause) {
      return err(PORTABILITY_ERRORS.writeFailed(cause));
    }
    const verified = await verifyApplied(this.gateway, changes);
    if (!verified.ok) return verified;
    return ok({
      written: conformed.trips.map((t) => t.id),
      replaced: replacements.length,
      deleted: deletions.length,
      backupId,
      warnings: [...plan.warnings, ...prepared.warnings, ...conformed.warnings],
    });
  }
}

/** Id `vjr_…` del perfil legacy de este dispositivo (solo para vincular `viajeroId`, D-24). */
export function legacyProfileId(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const p: unknown = JSON.parse(raw);
    return typeof p === 'object' && p !== null && typeof (p as { id?: unknown }).id === 'string'
      ? (p as { id: string }).id
      : null;
  } catch {
    return null;
  }
}

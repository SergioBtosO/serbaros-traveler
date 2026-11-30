import type { ImportWarning } from '../domain/import-plan';
import type { Clock } from '@/shared/kernel/application/clock';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import type { BackupStore } from './backup-store';
import { PORTABILITY_ERRORS } from './data-portability-errors';
import type { Hasher } from './hasher';
import type { LegacyFormatReader } from './legacy-format-reader';
import type { MigrationLog } from './migration-log';
import type { ProfileGateway } from './profile-gateway';
import type { TripChanges, TripDataGateway } from './trip-data-gateway';
import { snapshotCurrentData } from './trip-preparation';
import { verifyApplied } from './verify-applied';

export interface RestoreSummary {
  readonly restoredTrips: number;
  readonly removedTrips: number;
  readonly profileRestored: boolean;
  /** Migraciones revocadas: las aplicadas desde el snapshot restaurado (M3). */
  readonly revokedMigrations: number;
  /** Snapshot del estado justo antes de restaurar: la restauración también se puede deshacer. */
  readonly preRestoreBackupId: string;
  /**
   * Lo que se ajustó al restaurar, p. ej. una portada o una foto cuyo blob ya no está en el dispositivo
   * (`ATTACHMENT_DROPPED`): /respaldo lo enseña, como tras importar.
   */
  readonly warnings: readonly ImportWarning[];
}

/**
 * `RestoreBackup` (ADR-014): devuelve los viajes y el perfil al estado de un snapshot local, con sus
 * mismos ids. Exige confirmación explícita, comprueba el checksum y guarda antes un snapshot del
 * estado actual (`pre-restore`). Las claves legacy no se tocan.
 */
export class RestoreBackup {
  constructor(
    private readonly backups: BackupStore,
    private readonly reader: LegacyFormatReader,
    private readonly gateway: TripDataGateway,
    private readonly profiles: ProfileGateway,
    private readonly log: MigrationLog,
    private readonly hasher: Hasher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    backupId: string,
    confirmation: { readonly confirmed: boolean },
  ): Promise<Result<RestoreSummary, DomainError>> {
    if (!confirmation.confirmed) {
      return err(domainError('RESTORE_NOT_CONFIRMED', 'Restaurar exige confirmación explícita'));
    }
    let stored;
    try {
      stored = await this.backups.get(backupId);
    } catch (cause) {
      return err(PORTABILITY_ERRORS.storageUnavailable(cause));
    }
    if (!stored) return err(PORTABILITY_ERRORS.backupNotFound(backupId));
    if ((await this.hasher.sha256(stored.payload)) !== stored.checksum) {
      return err(PORTABILITY_ERRORS.backupCorrupt(backupId));
    }
    const parsed = this.reader.parseFile(stored.payload, this.clock.now());
    if (!parsed.ok) return err(PORTABILITY_ERRORS.backupCorrupt(backupId));
    if (parsed.value.format !== 'native-v5' && parsed.value.format !== 'native-v6') {
      return err(PORTABILITY_ERRORS.backupCorrupt(backupId));
    }

    let preRestoreBackupId: string;
    let current;
    let revoke: string[];
    try {
      current = await this.gateway.list();
      // Las migraciones hechas a partir de este snapshot dejan de estar aplicadas al restaurarlo (M3).
      const restoredAt = stored.createdAt;
      revoke = (await this.log.list())
        .filter((r) => r.backupId === backupId || r.appliedAt >= restoredAt)
        .map((r) => r.id);
      preRestoreBackupId = await snapshotCurrentData({
        gateway: this.gateway,
        profiles: this.profiles,
        backups: this.backups,
        hasher: this.hasher,
        id: this.ids.next(),
        now: this.clock.now(),
        reason: 'pre-restore',
      });
    } catch (cause) {
      return err(PORTABILITY_ERRORS.backupFailed(cause));
    }

    const profile = parsed.value.profile;
    try {
      const { trips, warnings } = await this.gateway.conform(parsed.value.trips);
      const keep = new Set(trips.map((t) => t.id));
      const changes: TripChanges = {
        put: trips,
        delete: [],
        replaceAll: true,
        revokeMigrations: revoke,
        ...(profile ? { restoreProfile: profile } : {}),
      };
      await this.gateway.apply(changes);
      const verified = await verifyApplied(this.gateway, changes);
      if (!verified.ok) return verified;
      return ok({
        restoredTrips: trips.length,
        removedTrips: current.filter((t) => !keep.has(t.id)).length,
        profileRestored: profile !== null,
        revokedMigrations: revoke.length,
        preRestoreBackupId,
        warnings,
      });
    } catch (cause) {
      return err(PORTABILITY_ERRORS.writeFailed(cause));
    }
  }
}

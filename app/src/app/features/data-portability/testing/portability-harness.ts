import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { ApplyImport } from '../application/apply-import.use-case';
import { ExportBackup } from '../application/export-backup.use-case';
import type { LegacyFormatReader } from '../application/legacy-format-reader';
import type { LegacyKey } from '../application/legacy-storage-reader';
import { MigrateLegacyStorage } from '../application/migrate-legacy-storage.use-case';
import { GetMigrationStatusQuery, ListLocalBackupsQuery } from '../application/portability.queries';
import { PreviewImport } from '../application/preview-import.use-case';
import { RestoreBackup } from '../application/restore-backup.use-case';
import type { PortableProfile } from '../domain/portable-trip';
import {
  InMemoryBackupStore,
  InMemoryLegacyStorageReader,
  InMemoryMigrationLog,
  InMemoryProfileGateway,
  InMemoryTripDataGateway,
  RecordingFileExporter,
  TestHasher,
} from './in-memory-portability-doubles';
import { NOW } from './legacy-fixtures';

/**
 * Todos los casos de uso de data-portability cableados con dobles en memoria. El ACL se inyecta
 * (los specs de integración pasan el real; DR-10 impide importarlo desde `testing/`).
 */
export function portabilityHarness(
  reader: LegacyFormatReader,
  legacy: Partial<Record<LegacyKey, string>> = {},
  profile: PortableProfile | null = null,
) {
  const storage = new InMemoryLegacyStorageReader(legacy);
  const hasher = new TestHasher();
  const backups = new InMemoryBackupStore();
  const log = new InMemoryMigrationLog();
  const gateway = new InMemoryTripDataGateway();
  gateway.migrationLog = log;
  const profiles = new InMemoryProfileGateway(profile);
  gateway.profiles = profiles;
  const exporter = new RecordingFileExporter();
  const ids = new SequentialIdGenerator();
  const clock = new FixedClock(NOW);
  return {
    storage,
    reader,
    hasher,
    backups,
    log,
    gateway,
    profiles,
    exporter,
    ids,
    clock,
    migrate: new MigrateLegacyStorage(
      storage,
      reader,
      hasher,
      backups,
      log,
      gateway,
      profiles,
      ids,
      clock,
    ),
    preview: new PreviewImport(reader, gateway, clock),
    apply: new ApplyImport(gateway, profiles, backups, storage, hasher, ids, clock),
    exportBackup: new ExportBackup(gateway, profiles, hasher, exporter, clock),
    restore: new RestoreBackup(backups, reader, gateway, profiles, log, hasher, ids, clock),
    listBackups: new ListLocalBackupsQuery(backups),
    status: new GetMigrationStatusQuery(storage, log),
  };
}

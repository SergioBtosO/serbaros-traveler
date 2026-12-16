import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { ApplyImport } from '../application/apply-import.use-case';
import { ExportBackup } from '../application/export-backup.use-case';
import {
  DismissLegacyNotice,
  EraseAllData,
  EraseLegacyStorage,
  ExportLegacyData,
  GetLegacyDataStatusQuery,
} from '../application/legacy-data.use-cases';
import type { LegacyFormatReader } from '../application/legacy-format-reader';
import type { LegacyKey } from '../application/legacy-storage-reader';
import {
  ListExportableTripsQuery,
  ListLocalBackupsQuery,
} from '../application/portability.queries';
import { PreviewImport } from '../application/preview-import.use-case';
import { RestoreBackup } from '../application/restore-backup.use-case';
import type { PortableProfile } from '../domain/portable-trip';
import {
  InMemoryBackupStore,
  InMemoryLegacyNoticeState,
  InMemoryLegacyStorageEraser,
  InMemoryLegacyStorageReader,
  InMemoryLocalDataEraser,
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
  const notice = new InMemoryLegacyNoticeState();
  const legacyEraser = new InMemoryLegacyStorageEraser(storage);
  const eraser = new InMemoryLocalDataEraser(() => {
    gateway.trips.clear();
    profiles.profile = null;
    backups.backups.splice(0);
    log.records.splice(0);
    notice.dismissedAt = null;
    notice.exportedAt = null;
  });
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
    preview: new PreviewImport(reader, gateway, clock),
    apply: new ApplyImport(gateway, profiles, backups, storage, hasher, ids, clock),
    exportBackup: new ExportBackup(gateway, profiles, hasher, exporter, clock),
    restore: new RestoreBackup(backups, reader, gateway, profiles, log, hasher, ids, clock),
    listBackups: new ListLocalBackupsQuery(backups),
    listTrips: new ListExportableTripsQuery(gateway),
    notice,
    legacyEraser,
    eraser,
    legacyStatus: new GetLegacyDataStatusQuery(storage, notice),
    exportLegacy: new ExportLegacyData(storage, exporter, clock, notice),
    dismissNotice: new DismissLegacyNotice(notice, clock),
    eraseLegacy: new EraseLegacyStorage(legacyEraser, notice, clock),
    eraseAll: new EraseAllData(eraser),
  };
}

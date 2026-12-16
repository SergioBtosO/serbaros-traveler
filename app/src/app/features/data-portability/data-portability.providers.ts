import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { Clock } from '@/shared/kernel/application/clock';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { LocalDataEraser } from '@/shared/kernel/application/local-data-eraser';
import { ApplyImport } from './application/apply-import.use-case';
import { BackupStore } from './application/backup-store';
import { ExportBackup } from './application/export-backup.use-case';
import { FileExporter } from './application/file-exporter';
import { Hasher } from './application/hasher';
import { EraseAllData } from './application/legacy-data.use-cases';
import { LegacyFormatReader } from './application/legacy-format-reader';
import { LegacyStorageReader } from './application/legacy-storage-reader';
import { MigrationLog } from './application/migration-log';
import { PendingTripPayloadStore } from './application/pending-trip-payload-store';
import { ListExportableTripsQuery, ListLocalBackupsQuery } from './application/portability.queries';
import { PreviewImport } from './application/preview-import.use-case';
import { ProfileGateway } from './application/profile-gateway';
import { RestoreBackup } from './application/restore-backup.use-case';
import { TripDataGateway } from './application/trip-data-gateway';
import { WebCryptoHasher } from './infrastructure/crypto/web-crypto-hasher';
import { DexieBackupStore } from './infrastructure/dexie/dexie-backup-store';
import { DexieMigrationLog } from './infrastructure/dexie/dexie-migration-log';
import { DexiePendingTripPayloadStore } from './infrastructure/dexie/dexie-pending-trip-payload-store';
import { DexieTripDataGateway } from './infrastructure/dexie/dexie-trip-data-gateway';
import { JsonLegacyFormatReader } from './infrastructure/legacy-format/json-legacy-format-reader';
import { ProfileQueryGateway } from './infrastructure/profile/profile-query-gateway';
import { LEGACY_NOTICE_PROVIDERS } from './legacy-notice.providers';

/**
 * Composición DI de data-portability (hexagonal §6). Va en los `providers` de su ruta diferida
 * (`/respaldo`, ADR-023), hija del shell: ahí ya están trips, planning y profile, cuyas public-api
 * usa `DexieTripDataGateway`.
 */
export function provideDataPortabilityFeature(): EnvironmentProviders {
  return makeEnvironmentProviders([
    ...LEGACY_NOTICE_PROVIDERS,
    { provide: LegacyFormatReader, useClass: JsonLegacyFormatReader },
    { provide: Hasher, useClass: WebCryptoHasher },
    { provide: BackupStore, useClass: DexieBackupStore },
    { provide: MigrationLog, useClass: DexieMigrationLog },
    { provide: PendingTripPayloadStore, useClass: DexiePendingTripPayloadStore },
    { provide: TripDataGateway, useClass: DexieTripDataGateway },
    { provide: ProfileGateway, useClass: ProfileQueryGateway },
    {
      provide: PreviewImport,
      useFactory: (r: LegacyFormatReader, g: TripDataGateway, c: Clock) =>
        new PreviewImport(r, g, c),
      deps: [LegacyFormatReader, TripDataGateway, Clock],
    },
    {
      provide: ApplyImport,
      useFactory: (
        g: TripDataGateway,
        p: ProfileGateway,
        b: BackupStore,
        s: LegacyStorageReader,
        h: Hasher,
        i: IdGenerator,
        c: Clock,
      ) => new ApplyImport(g, p, b, s, h, i, c),
      deps: [
        TripDataGateway,
        ProfileGateway,
        BackupStore,
        LegacyStorageReader,
        Hasher,
        IdGenerator,
        Clock,
      ],
    },
    {
      provide: ExportBackup,
      useFactory: (g: TripDataGateway, p: ProfileGateway, h: Hasher, e: FileExporter, c: Clock) =>
        new ExportBackup(g, p, h, e, c),
      deps: [TripDataGateway, ProfileGateway, Hasher, FileExporter, Clock],
    },
    {
      provide: RestoreBackup,
      useFactory: (
        b: BackupStore,
        r: LegacyFormatReader,
        g: TripDataGateway,
        p: ProfileGateway,
        l: MigrationLog,
        h: Hasher,
        i: IdGenerator,
        c: Clock,
      ) => new RestoreBackup(b, r, g, p, l, h, i, c),
      deps: [
        BackupStore,
        LegacyFormatReader,
        TripDataGateway,
        ProfileGateway,
        MigrationLog,
        Hasher,
        IdGenerator,
        Clock,
      ],
    },
    {
      provide: ListLocalBackupsQuery,
      useFactory: (b: BackupStore) => new ListLocalBackupsQuery(b),
      deps: [BackupStore],
    },
    {
      provide: ListExportableTripsQuery,
      useFactory: (g: TripDataGateway) => new ListExportableTripsQuery(g),
      deps: [TripDataGateway],
    },
    {
      provide: EraseAllData,
      useFactory: (e: LocalDataEraser) => new EraseAllData(e),
      deps: [LocalDataEraser],
    },
  ]);
}

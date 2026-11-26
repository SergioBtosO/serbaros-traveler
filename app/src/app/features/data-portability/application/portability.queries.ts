import type { BackupStore, BackupSummary } from './backup-store';
import {
  LEGACY_KEY_ORDER,
  type LegacyKey,
  type LegacyStorageReader,
} from './legacy-storage-reader';
import type { MigrationLog, MigrationRecord } from './migration-log';

/** `ListLocalBackupsQuery`: snapshots locales, el más reciente primero, sin su contenido. */
export class ListLocalBackupsQuery {
  constructor(private readonly backups: BackupStore) {}

  execute(): Promise<readonly BackupSummary[]> {
    return this.backups.list();
  }
}

export interface MigrationStatus {
  /** Claves legacy presentes en este dispositivo (solo nombres, nunca contenido). */
  readonly legacyKeys: readonly LegacyKey[];
  readonly lastMigration: MigrationRecord | null;
}

/** `GetMigrationStatusQuery`: qué hay en `localStorage` y cuál fue la última migración. */
export class GetMigrationStatusQuery {
  constructor(
    private readonly storage: LegacyStorageReader,
    private readonly log: MigrationLog,
  ) {}

  async execute(): Promise<MigrationStatus> {
    const snapshot = await this.storage.read();
    return {
      legacyKeys: LEGACY_KEY_ORDER.filter((k) => snapshot[k] !== null),
      lastMigration: await this.log.latest(),
    };
  }
}

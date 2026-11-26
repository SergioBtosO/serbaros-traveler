import type { BackupStore, BackupSummary } from './backup-store';

/** `ListLocalBackupsQuery`: snapshots locales, el más reciente primero, sin su contenido. */
export class ListLocalBackupsQuery {
  constructor(private readonly backups: BackupStore) {}

  execute(): Promise<readonly BackupSummary[]> {
    return this.backups.list();
  }
}

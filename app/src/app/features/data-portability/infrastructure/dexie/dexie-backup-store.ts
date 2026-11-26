import { Injectable, inject } from '@angular/core';
import { DataPortabilityDbTables } from '@/shared/infrastructure/db/data-portability-tables';
import { BackupStore, type BackupSummary, type StoredBackup } from '../../application/backup-store';

/** Adaptador Dexie de `BackupStore` sobre la tabla `backups` (hexagonal §4, DR-13c). */
@Injectable()
export class DexieBackupStore extends BackupStore {
  private readonly tables = inject(DataPortabilityDbTables);

  async save(backup: StoredBackup): Promise<void> {
    await this.tables.backups.put({ ...backup });
  }

  async get(id: string): Promise<StoredBackup | null> {
    return (await this.tables.backups.get(id)) ?? null;
  }

  async list(): Promise<readonly BackupSummary[]> {
    // Sin el payload: la lista no carga en memoria los respaldos completos.
    const rows: BackupSummary[] = [];
    await this.tables.backups
      .orderBy('createdAt')
      .reverse()
      .each((b) => {
        rows.push({
          id: b.id,
          createdAt: b.createdAt,
          reason: b.reason,
          checksum: b.checksum,
          sizeBytes: b.sizeBytes,
          format: b.format,
          label: b.label,
        });
      });
    return rows;
  }

  async delete(id: string): Promise<void> {
    await this.tables.backups.delete(id);
  }
}

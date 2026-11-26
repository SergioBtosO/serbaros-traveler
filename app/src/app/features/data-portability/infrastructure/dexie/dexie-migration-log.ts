import { Injectable, inject } from '@angular/core';
import { DataPortabilityDbTables } from '@/shared/infrastructure/db/data-portability-tables';
import { MigrationLog, type MigrationRecord } from '../../application/migration-log';

/**
 * Adaptador Dexie de `MigrationLog` sobre la tabla `migrations` (índice `[sourceKey+checksum]`).
 * Solo lee: los registros se escriben con los viajes, en la transacción de `TripDataGateway.apply`.
 */
@Injectable()
export class DexieMigrationLog extends MigrationLog {
  private readonly tables = inject(DataPortabilityDbTables);

  async find(sourceKey: string, checksum: string): Promise<MigrationRecord | null> {
    return (
      (await this.tables.migrations
        .where('[sourceKey+checksum]')
        .equals([sourceKey, checksum])
        .first()) ?? null
    );
  }

  async latest(): Promise<MigrationRecord | null> {
    return (await this.tables.migrations.orderBy('appliedAt').last()) ?? null;
  }

  async list(): Promise<readonly MigrationRecord[]> {
    return this.tables.migrations.orderBy('appliedAt').toArray();
  }
}

import { Injectable, inject } from '@angular/core';
import { FinanceDbTables, type MigrationRecord } from '@/shared/infrastructure/db/finance-tables';
import type { TripId } from '@/shared/kernel/domain/ids';
import { parseInstant } from '@/shared/kernel/domain/time';
import {
  PAYMENTS_MIGRATION_SOURCE,
  PaymentsMigrationLog,
  type PaymentsMigration,
} from '../../application/finance-ports';

/**
 * Adaptador Dexie de `PaymentsMigrationLog` sobre la tabla compartida `migrations` (B1, ADR-005).
 */
@Injectable()
export class DexiePaymentsMigrationLog extends PaymentsMigrationLog {
  private readonly tables = inject(FinanceDbTables);

  private ofTrip(tripId: TripId) {
    return this.tables.migrations
      .where('[sourceKey+checksum]')
      .between(
        [PAYMENTS_MIGRATION_SOURCE, `${tripId}:`],
        [PAYMENTS_MIGRATION_SOURCE, `${tripId}:\uffff`],
      );
  }

  async find(tripId: TripId): Promise<PaymentsMigration | null> {
    const record = await this.ofTrip(tripId).first();
    const appliedAt = record ? parseInstant(record.appliedAt) : null;
    if (!record || !appliedAt) return null;
    return {
      id: record.id,
      tripId,
      appliedAt,
      checksum: record.checksum.slice(tripId.length + 1),
      counts: record.counts,
      idMap: record.idMap,
    };
  }

  async record(migration: PaymentsMigration): Promise<void> {
    const record: MigrationRecord = {
      id: migration.id,
      sourceKey: PAYMENTS_MIGRATION_SOURCE,
      checksum: `${migration.tripId}:${migration.checksum}`,
      appliedAt: migration.appliedAt,
      backupId: '',
      counts: { ...migration.counts },
      idMap: { ...migration.idMap },
    };
    await this.tables.migrations.add(record);
  }
}

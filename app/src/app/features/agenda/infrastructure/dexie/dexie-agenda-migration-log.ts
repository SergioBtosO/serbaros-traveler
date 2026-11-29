import { Injectable, inject } from '@angular/core';
import { AgendaDbTables, type MigrationRecord } from '@/shared/infrastructure/db/agenda-tables';
import type { TripId } from '@/shared/kernel/domain/ids';
import { parseInstant } from '@/shared/kernel/domain/time';
import {
  AGENDA_MIGRATION_SOURCE,
  AgendaMigrationLog,
  type AgendaMigration,
} from '../../application/agenda-migration-log';

/**
 * Adaptador Dexie de AgendaMigrationLog sobre la tabla `migrations` (índice `[sourceKey+checksum]`).
 * El `checksum` guardado es `<tripId>:<huella del payload>`, así que se busca por el prefijo del viaje.
 * `backupId` va vacío: consumir no reescribe ni borra datos legacy (el payload se queda), así que no
 * hace falta snapshot.
 */
@Injectable()
export class DexieAgendaMigrationLog extends AgendaMigrationLog {
  private readonly tables = inject(AgendaDbTables);

  private ofTrip(tripId: TripId) {
    return this.tables.migrations
      .where('[sourceKey+checksum]')
      .between(
        [AGENDA_MIGRATION_SOURCE, `${tripId}:`],
        [AGENDA_MIGRATION_SOURCE, `${tripId}:\uffff`],
      );
  }

  async find(tripId: TripId): Promise<AgendaMigration | null> {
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

  async record(migration: AgendaMigration): Promise<void> {
    const record: MigrationRecord = {
      id: migration.id,
      sourceKey: AGENDA_MIGRATION_SOURCE,
      checksum: `${migration.tripId}:${migration.checksum}`,
      appliedAt: migration.appliedAt,
      backupId: '',
      counts: { ...migration.counts },
      idMap: { ...migration.idMap },
    };
    await this.tables.migrations.add(record);
  }

  async removeForTrip(tripId: TripId): Promise<void> {
    await this.ofTrip(tripId).delete();
  }
}

import { Injectable, inject } from '@angular/core';
import { AgendaDbTables } from '@/shared/infrastructure/db/agenda-tables';
import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { AgendaEntryId, TripId } from '@/shared/kernel/domain/ids';
import { AgendaEntryRepository, ExperienceRepository } from '../../application/agenda-repositories';
import type { AgendaEntry } from '../../domain/agenda-entry';
import type { Experience } from '../../domain/experience';
import { serializeScheduleItemKey, type ScheduleItemKey } from '../../domain/schedule-item-key';
import {
  toAgendaEntry,
  toAgendaEntryRecord,
  toExperience,
  toExperienceRecord,
} from './agenda-record-mappers';

/** Límite superior de las claves de texto en los rangos de índices compuestos. */
const MAX = '\uffff';

/**
 * Adaptador Dexie de AgendaEntryRepository (tabla `agendaEntries`, ADR-009). El control optimista lee
 * y escribe en la misma transacción (si ya hay una abierta, Dexie la reutiliza).
 */
@Injectable()
export class DexieAgendaEntryRepository extends AgendaEntryRepository {
  private readonly tables = inject(AgendaDbTables);

  async get(id: AgendaEntryId): Promise<AgendaEntry | null> {
    const record = await this.tables.agendaEntries.get(id);
    return record ? toAgendaEntry(record) : null;
  }

  async listByTrip(tripId: TripId): Promise<readonly AgendaEntry[]> {
    const records = await this.tables.agendaEntries
      .where('[tripId+date]')
      .between([tripId, ''], [tripId, MAX])
      .toArray();
    return records.map(toAgendaEntry).filter((e): e is AgendaEntry => e !== null);
  }

  async save(entry: AgendaEntry): Promise<void> {
    const table = this.tables.agendaEntries;
    await table.db.transaction('rw', table, async () => {
      const stored = await table.get(entry.id);
      if ((stored?.version ?? 0) !== entry.meta.version - 1) {
        throw new ConcurrencyConflictError('AgendaEntry', entry.id);
      }
      await table.put(toAgendaEntryRecord(entry));
    });
  }

  async delete(id: AgendaEntryId): Promise<void> {
    await this.tables.agendaEntries.delete(id);
  }

  async deleteByTrip(tripId: TripId): Promise<void> {
    await this.tables.agendaEntries.where('tripId').equals(tripId).delete();
  }
}

/** Adaptador Dexie de ExperienceRepository (tabla `experiences`, clave `[tripId+itemKey]`). */
@Injectable()
export class DexieExperienceRepository extends ExperienceRepository {
  private readonly tables = inject(AgendaDbTables);

  async get(tripId: TripId, key: ScheduleItemKey): Promise<Experience | null> {
    const record = await this.tables.experiences.get([tripId, serializeScheduleItemKey(key)]);
    return record ? toExperience(record) : null;
  }

  async listByTrip(tripId: TripId): Promise<readonly Experience[]> {
    const records = await this.tables.experiences.where('tripId').equals(tripId).toArray();
    return records.map(toExperience).filter((e): e is Experience => e !== null);
  }

  async save(experience: Experience): Promise<void> {
    const table = this.tables.experiences;
    const key: [string, string] = [experience.tripId, serializeScheduleItemKey(experience.itemKey)];
    await table.db.transaction('rw', table, async () => {
      const stored = await table.get(key);
      if ((stored?.version ?? 0) !== experience.meta.version - 1) {
        throw new ConcurrencyConflictError('Experience', key.join('|'));
      }
      await table.put(toExperienceRecord(experience));
    });
  }

  async delete(tripId: TripId, key: ScheduleItemKey): Promise<void> {
    await this.tables.experiences.delete([tripId, serializeScheduleItemKey(key)]);
  }

  async deleteByTrip(tripId: TripId): Promise<void> {
    await this.tables.experiences.where('tripId').equals(tripId).delete();
  }
}

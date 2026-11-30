import { Injectable, inject } from '@angular/core';
import type { AgendaEntryRecord, ExperienceRecord } from '@/shared/infrastructure/db/agenda-tables';
import { parseLegacyId, type TripId } from '@/shared/kernel/domain/ids';
import { parseInstant, type Instant } from '@/shared/kernel/domain/time';
import { AgendaMigrationLog, type AgendaMigration } from '../../application/agenda-migration-log';
import { AgendaEntryRepository, ExperienceRepository } from '../../application/agenda-repositories';
import {
  ExportTripAgenda,
  InvalidPortableAgendaError,
  PORTABLE_AGENDA_SCHEMA,
  RestoreTripAgenda,
  type PortableAgendaMigration,
  type PortableExperienceRecord,
  type PortableTripAgenda,
} from '../../application/trip-agenda-portability';
import type { AgendaEntry } from '../../domain/agenda-entry';
import type { Experience } from '../../domain/experience';
import { serializeScheduleItemKey } from '../../domain/schedule-item-key';
import {
  AGENDA_RECORD_SCHEMA,
  toAgendaEntry,
  toAgendaEntryRecord,
  toExperience,
  toExperienceRecord,
} from './agenda-record-mappers';

const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);

const portableEntry = (entry: AgendaEntry) => {
  const r = toAgendaEntryRecord(entry);
  return {
    id: r.id,
    date: r.date,
    legacyId: r.legacyId ?? null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    data: r.data,
  };
};

const portableExperience = (experience: Experience): PortableExperienceRecord => {
  const r = toExperienceRecord(experience);
  const { photo: _photo, ...data } = r.data as Record<string, unknown>;
  void _photo;
  return {
    itemKey: r.itemKey,
    photo: experience.photo ? { ...experience.photo } : null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    data,
  };
};

const portableMigration = (m: AgendaMigration): PortableAgendaMigration => ({
  id: m.id,
  appliedAt: m.appliedAt,
  checksum: m.checksum,
  counts: { ...m.counts },
  idMap: { ...m.idMap },
});

function migrationOf(tripId: TripId, raw: PortableAgendaMigration): AgendaMigration | null {
  const appliedAt = parseInstant(String(raw?.appliedAt ?? ''));
  if (!appliedAt || typeof raw.id !== 'string' || raw.id === '') return null;
  if (typeof raw.checksum !== 'string') return null;
  const counts: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw.counts ?? {})) {
    if (UNSAFE.has(k) || !Number.isSafeInteger(v)) return null;
    counts[k] = v;
  }
  const idMap: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw.idMap ?? {})) {
    if (UNSAFE.has(k) || typeof v !== 'string') return null;
    idMap[k] = v;
  }
  return { id: raw.id, tripId, appliedAt, checksum: raw.checksum, counts, idMap };
}

interface Rehydrated {
  readonly entries: readonly AgendaEntry[];
  readonly experiences: readonly Experience[];
  readonly migration: AgendaMigration | null;
  readonly skipped: number;
}

/** Valida con los mappers de registro (los mismos que al leer de IndexedDB). */
function rehydrate(tripId: TripId, data: PortableTripAgenda): Rehydrated {
  const rawEntries = Array.isArray(data.entries) ? data.entries : [];
  const rawExperiences = Array.isArray(data.experiences) ? data.experiences : [];
  if (data.schema !== PORTABLE_AGENDA_SCHEMA) {
    return {
      entries: [],
      experiences: [],
      migration: null,
      skipped: rawEntries.length + rawExperiences.length + (data.legacyImport ? 1 : 0),
    };
  }
  let skipped = 0;
  const entryIds = new Set<string>();
  const entries: AgendaEntry[] = [];
  for (const raw of rawEntries) {
    const legacyId = raw?.legacyId ? parseLegacyId(String(raw.legacyId)) : null;
    const record: AgendaEntryRecord = {
      id: String(raw?.id ?? ''),
      tripId,
      date: String(raw?.date ?? ''),
      ...(legacyId ? { legacyId } : {}),
      schemaVersion: AGENDA_RECORD_SCHEMA,
      version: 1,
      createdAt: String(raw?.createdAt ?? '') as Instant,
      updatedAt: String(raw?.updatedAt ?? '') as Instant,
      data: { ...(raw?.data ?? {}) },
    };
    const entry = entryIds.has(record.id) ? null : toAgendaEntry(record);
    if (!entry) {
      skipped += 1;
      continue;
    }
    entryIds.add(entry.id);
    entries.push(entry);
  }
  const keys = new Set<string>();
  const experiences: Experience[] = [];
  for (const raw of rawExperiences) {
    const record: ExperienceRecord = {
      tripId,
      itemKey: String(raw?.itemKey ?? ''),
      schemaVersion: AGENDA_RECORD_SCHEMA,
      version: 1,
      createdAt: String(raw?.createdAt ?? '') as Instant,
      updatedAt: String(raw?.updatedAt ?? '') as Instant,
      data: { ...(raw?.data ?? {}), photo: raw?.photo ?? null },
    };
    const experience = toExperience(record);
    const key = experience ? serializeScheduleItemKey(experience.itemKey) : '';
    if (!experience || keys.has(key)) {
      skipped += 1;
      continue;
    }
    keys.add(key);
    experiences.push(experience);
  }
  let migration: AgendaMigration | null = null;
  if (data.legacyImport) {
    migration = migrationOf(tripId, data.legacyImport);
    if (!migration) skipped += 1;
  }
  return { entries, experiences, migration, skipped };
}

const portable = (r: Rehydrated): PortableTripAgenda => ({
  schema: PORTABLE_AGENDA_SCHEMA,
  entries: r.entries.map(portableEntry),
  experiences: r.experiences.map(portableExperience),
  legacyImport: r.migration ? portableMigration(r.migration) : null,
});

/** Adaptador de ExportTripAgenda sobre los repositorios y el registro de consumo de agenda. */
@Injectable()
export class RepositoryExportTripAgenda extends ExportTripAgenda {
  private readonly entries = inject(AgendaEntryRepository);
  private readonly experiences = inject(ExperienceRepository);
  private readonly log = inject(AgendaMigrationLog);

  async execute(tripId: TripId): Promise<PortableTripAgenda | null> {
    const [entries, experiences, migration] = await Promise.all([
      this.entries.listByTrip(tripId),
      this.experiences.listByTrip(tripId),
      this.log.find(tripId),
    ]);
    if (entries.length === 0 && experiences.length === 0 && !migration) return null;
    return portable({ entries, experiences, migration, skipped: 0 });
  }
}

/** Adaptador de RestoreTripAgenda: escribe con los repositorios y `AgendaMigrationLog`. */
@Injectable()
export class RepositoryRestoreTripAgenda extends RestoreTripAgenda {
  private readonly entries = inject(AgendaEntryRepository);
  private readonly experiences = inject(ExperienceRepository);
  private readonly log = inject(AgendaMigrationLog);

  conform(
    tripId: TripId,
    data: PortableTripAgenda,
  ): { readonly data: PortableTripAgenda | null; readonly skipped: number } {
    const r = rehydrate(tripId, data);
    const empty = r.entries.length === 0 && r.experiences.length === 0 && !r.migration;
    return { data: empty ? null : portable(r), skipped: r.skipped };
  }

  async execute(tripId: TripId, data: PortableTripAgenda): Promise<void> {
    const r = rehydrate(tripId, data);
    if (r.skipped > 0) {
      throw new InvalidPortableAgendaError(`${r.skipped} registros de agenda no válidos`);
    }
    for (const entry of r.entries) await this.entries.save(entry);
    for (const experience of r.experiences) await this.experiences.save(experience);
    if (r.migration) await this.log.record(r.migration);
  }
}

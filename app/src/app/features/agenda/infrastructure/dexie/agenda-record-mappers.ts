import type { AgendaEntryRecord, ExperienceRecord } from '@/shared/infrastructure/db/agenda-tables';
import { isValidMetadata, type EntityMetadata } from '@/shared/kernel/domain/entity-metadata';
import { fileRef, type FileRef } from '@/shared/kernel/domain/file-ref';
import type { AgendaEntryId, FileId, LegacyId, TripId } from '@/shared/kernel/domain/ids';
import { parseInstant } from '@/shared/kernel/domain/time';
import { createAgendaEntry, type AgendaEntry } from '../../domain/agenda-entry';
import { parseRating, type Experience } from '../../domain/experience';
import { parseScheduleItemKey, serializeScheduleItemKey } from '../../domain/schedule-item-key';

/** Versión del formato de `data`. Subirla exige un `upgrade` en TravelerDb y su test. */
export const AGENDA_RECORD_SCHEMA = 1;

function metaOf(record: AgendaEntryRecord | ExperienceRecord): EntityMetadata | null {
  const createdAt = parseInstant(String(record.createdAt ?? ''));
  const updatedAt = parseInstant(String(record.updatedAt ?? ''));
  if (!createdAt || !updatedAt) return null;
  const meta = { createdAt, updatedAt, version: Number(record.version) };
  return isValidMetadata(meta) ? meta : null;
}

const metaFields = (meta: EntityMetadata) => ({
  schemaVersion: AGENDA_RECORD_SCHEMA,
  version: meta.version,
  createdAt: meta.createdAt,
  updatedAt: meta.updatedAt,
});

export function toAgendaEntryRecord(entry: AgendaEntry): AgendaEntryRecord {
  return {
    id: entry.id,
    tripId: entry.tripId,
    date: entry.date,
    ...(entry.legacyId ? { legacyId: entry.legacyId } : {}),
    ...metaFields(entry.meta),
    data: {
      time: entry.time ?? '',
      type: entry.type,
      title: entry.title,
      location: entry.location,
      notes: entry.notes,
    },
  };
}

/** Rehidrata validando con el dominio. Un registro ilegible es `null` (nunca se reescribe). */
export function toAgendaEntry(record: AgendaEntryRecord): AgendaEntry | null {
  if (record.schemaVersion !== AGENDA_RECORD_SCHEMA) return null;
  const meta = metaOf(record);
  if (!meta) return null;
  const data = record.data ?? {};
  const result = createAgendaEntry(
    record.id as AgendaEntryId,
    record.tripId as TripId,
    {
      date: String(record.date ?? ''),
      time: String(data['time'] ?? ''),
      type: String(data['type'] ?? ''),
      title: String(data['title'] ?? ''),
      location: String(data['location'] ?? ''),
      notes: String(data['notes'] ?? ''),
    },
    meta,
    record.legacyId as LegacyId | undefined,
  );
  return result.ok ? result.value : null;
}

export function toExperienceRecord(experience: Experience): ExperienceRecord {
  return {
    tripId: experience.tripId,
    itemKey: serializeScheduleItemKey(experience.itemKey),
    ...metaFields(experience.meta),
    data: {
      done: experience.done,
      rating: experience.rating,
      review: experience.review,
      photo: experience.photo ? { ...experience.photo } : null,
    },
  };
}

/** `null` = sin foto; `undefined` = foto ilegible (el registro entero se trata como ilegible). */
function photoOf(raw: unknown): FileRef | null | undefined {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object') return undefined;
  const value = raw as Record<string, unknown>;
  const fileId = String(value['fileId'] ?? '');
  if (!fileId) return undefined;
  const ref = fileRef(
    fileId as FileId,
    String(value['mimeType'] ?? ''),
    Number(value['sizeBytes']),
  );
  return ref.ok ? ref.value : undefined;
}

export function toExperience(record: ExperienceRecord): Experience | null {
  if (record.schemaVersion !== AGENDA_RECORD_SCHEMA) return null;
  const meta = metaOf(record);
  const itemKey = parseScheduleItemKey(String(record.itemKey ?? ''));
  const data = record.data ?? {};
  const rawRating = data['rating'];
  const rating = parseRating(
    rawRating === null || rawRating === undefined ? null : Number(rawRating),
  );
  const photo = photoOf(data['photo']);
  if (!meta || !itemKey || !rating.ok || photo === undefined) return null;
  return {
    tripId: record.tripId as TripId,
    itemKey,
    done: data['done'] === true,
    rating: rating.value,
    review: String(data['review'] ?? ''),
    photo,
    meta,
  };
}

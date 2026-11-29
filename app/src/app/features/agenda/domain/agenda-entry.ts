import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { EntityMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { AgendaEntryId, LegacyId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { cleanText } from '@/shared/kernel/domain/text';
import { parseLocalDate, type LocalDate } from '@/shared/kernel/domain/time';

/** Tipos de entrada del legacy (`AGENDA_TYPE_META`): actividad, comida, alojamiento, trayecto y nota. */
export const AGENDA_ENTRY_TYPES = ['activity', 'food', 'lodging', 'transport', 'note'] as const;
export type AgendaEntryType = (typeof AGENDA_ENTRY_TYPES)[number];

/** Hora local del día, `HH:MM` en 24 h. Sin zona: es la hora del lugar donde se está. */
export type LocalTime = string & { readonly __brand: 'LocalTime' };

/** Hora que propone el formulario al crear una entrada (RN-48). */
export const DEFAULT_ENTRY_TIME = '10:00' as LocalTime;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseLocalTime(value: string): LocalTime | null {
  return TIME.test(value) ? (value as LocalTime) : null;
}

/**
 * Entrada propia de la agenda (raíz simple, domain-model §4.4, RN-48): fecha y título obligatorios.
 * La hora es opcional (`null` = sin hora; las del legacy pueden venir vacías).
 */
export interface AgendaEntry {
  readonly id: AgendaEntryId;
  readonly tripId: TripId;
  readonly date: LocalDate;
  readonly time: LocalTime | null;
  readonly type: AgendaEntryType;
  readonly title: string;
  readonly location: string;
  readonly notes: string;
  readonly meta: EntityMetadata;
  readonly legacyId?: LegacyId;
}

/** Lo que llega del formulario (M09) o del payload legacy. */
export interface AgendaEntryDraft {
  readonly date: string;
  /** `''` = sin hora. */
  readonly time: string;
  readonly type: string;
  readonly title: string;
  readonly location: string;
  readonly notes: string;
}

type EntryFields = Pick<AgendaEntry, 'date' | 'time' | 'type' | 'title' | 'location' | 'notes'>;

function validate(draft: AgendaEntryDraft): Result<EntryFields, DomainError> {
  const title = cleanText(draft.title);
  if (!title) return err(domainError('AGENDA_ENTRY_TITLE_REQUIRED', 'La entrada necesita título'));
  const date = parseLocalDate(draft.date.trim());
  if (!date) return err(domainError('AGENDA_ENTRY_DATE_INVALID', 'Fecha no válida'));
  const rawTime = draft.time.trim();
  const time = rawTime ? parseLocalTime(rawTime) : null;
  if (rawTime && !time) return err(domainError('AGENDA_ENTRY_TIME_INVALID', 'Hora no válida'));
  if (!(AGENDA_ENTRY_TYPES as readonly string[]).includes(draft.type)) {
    return err(domainError('AGENDA_ENTRY_TYPE_INVALID', `Tipo no válido: ${draft.type}`));
  }
  return ok({
    date,
    time,
    type: draft.type as AgendaEntryType,
    title,
    location: cleanText(draft.location),
    notes: draft.notes.trim(),
  });
}

export function createAgendaEntry(
  id: AgendaEntryId,
  tripId: TripId,
  draft: AgendaEntryDraft,
  meta: EntityMetadata,
  legacyId?: LegacyId,
): Result<AgendaEntry, DomainError> {
  const fields = validate(draft);
  if (!fields.ok) return fields;
  return ok({ id, tripId, ...fields.value, meta, ...(legacyId ? { legacyId } : {}) });
}

/** Cambia los campos de la entrada. No toca `meta`: lo hace el caso de uso (ADR-019). */
export function reviseAgendaEntry(
  entry: AgendaEntry,
  draft: AgendaEntryDraft,
): Result<AgendaEntry, DomainError> {
  const fields = validate(draft);
  return fields.ok ? ok({ ...entry, ...fields.value }) : fields;
}

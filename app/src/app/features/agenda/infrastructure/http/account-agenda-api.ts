import type { AgendaEntryId, TripId } from '@/shared/kernel/domain/ids';
import { ok } from '@/shared/kernel/domain/result';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type { AccountApi } from '@/shared/infrastructure/http/account-api';
import type { ErrorContext } from '@/shared/infrastructure/http/account-errors';
import { FILE_PROBLEMS, type AccountFiles } from '@/shared/infrastructure/http/account-files';
import { apiMetadata, known, toFileRef } from '@/shared/infrastructure/http/api-mapping';
import { LastSeen } from '@/shared/infrastructure/http/last-seen';
import type { Schemas } from '@/shared/infrastructure/http/traveler-api';
import type {
  AddAgendaEntry,
  RemoveAgendaEntry,
  UpdateAgendaEntry,
} from '../../application/agenda-entry.use-cases';
import { AGENDA_CHANGED_ELSEWHERE, AGENDA_ENTRY_NOT_FOUND } from '../../application/agenda-errors';
import type {
  RemoveExperiencePhoto,
  SetExperiencePhoto,
  UpdateExperience,
} from '../../application/experience.use-cases';
import {
  AGENDA_ENTRY_TYPES,
  createAgendaEntry,
  type AgendaEntry,
  type LocalTime,
} from '../../domain/agenda-entry';
import { emptyExperience, reviseExperience, type Experience } from '../../domain/experience';
import {
  parseScheduleItemKey,
  serializeScheduleItemKey,
  type ScheduleItemKey,
} from '../../domain/schedule-item-key';

const ERRORS: ErrorContext = {
  conflict: () => AGENDA_CHANGED_ELSEWHERE,
  missing: () => AGENDA_ENTRY_NOT_FOUND,
  codes: FILE_PROBLEMS,
};

const toEntry = (tripId: TripId, value: Schemas['AgendaEntry']): AgendaEntry => ({
  id: value.id as AgendaEntryId,
  tripId,
  date: value.date as LocalDate,
  time: value.time as LocalTime | null,
  type: known(AGENDA_ENTRY_TYPES, value.type, 'activity'),
  title: value.title,
  location: value.location,
  notes: value.notes,
  meta: apiMetadata(value.version),
});

const fromEntry = (entry: AgendaEntry): Schemas['AgendaEntryInput'] => ({
  date: entry.date,
  time: entry.time,
  type: entry.type,
  title: entry.title,
  location: entry.location,
  notes: entry.notes,
});

const toExperience = (
  tripId: TripId,
  itemKey: ScheduleItemKey,
  value: Schemas['Experience'],
): Experience => ({
  tripId,
  itemKey,
  done: value.done,
  rating: value.rating as Experience['rating'],
  review: value.review,
  photo: toFileRef(value.photo),
  meta: apiMetadata(value.version ?? 0),
});

const experienceId = (tripId: TripId, itemKey: string) => `${tripId} ${itemKey}`;

/** Entradas y experiencias de la agenda de los viajes de la cuenta. */
export class AccountAgendaApi {
  private readonly entries = new LastSeen<AgendaEntry>();
  private readonly experiences = new LastSeen<Experience>();

  constructor(
    private readonly api: AccountApi,
    private readonly files: AccountFiles,
  ) {}

  async listEntries(tripId: TripId): Promise<readonly AgendaEntry[]> {
    const values = await this.api.query(tripId, () =>
      this.api.readAll('/trips/{tripId}/agenda-entries', { path: { tripId } }),
    );
    return values.map((value) => this.noteEntry(tripId, value));
  }

  async listExperiences(tripId: TripId): Promise<readonly Experience[]> {
    const values = await this.api.query(tripId, () =>
      this.api.readAll('/trips/{tripId}/experiences', { path: { tripId } }),
    );
    return values.flatMap((value) => {
      // Una clave que esta versión no entiende no se puede pintar.
      const key = parseScheduleItemKey(value.itemKey);
      return key ? [this.noteExperience(tripId, key, value)] : [];
    });
  }

  async experience(tripId: TripId, key: ScheduleItemKey): Promise<Experience | null> {
    const found = await this.api.query(tripId, () => this.loadExperience(tripId, key));
    return found.meta.version > 0 ? found : null;
  }

  add: AddAgendaEntry['execute'] = async (tripId, draft) => {
    const valid = createAgendaEntry('nueva' as AgendaEntryId, tripId, draft, apiMetadata(1));
    if (!valid.ok) return valid;
    return this.api.command(tripId, ERRORS, async () => {
      const { data } = await this.api.create('/trips/{tripId}/agenda-entries', 1, ([id]) => ({
        path: { tripId },
        body: { id, entry: fromEntry(valid.value) },
      }));
      return ok(this.noteEntry(tripId, data));
    });
  };

  update: UpdateAgendaEntry['execute'] = async (tripId, id, draft) => {
    const valid = createAgendaEntry(id, tripId, draft, apiMetadata(1));
    if (!valid.ok) return valid;
    return this.api.command(tripId, ERRORS, async () => {
      const data = await this.api.change('put', '/trips/{tripId}/agenda-entries/{agendaEntryId}', {
        path: { tripId, agendaEntryId: id },
        version: await this.entryVersion(tripId, id),
        body: fromEntry(valid.value),
      });
      return ok(this.noteEntry(tripId, data));
    });
  };

  /** El servidor borra también su experiencia. Que ya no exista es lo que se pedía. */
  remove: RemoveAgendaEntry['execute'] = async (tripId, id) => {
    const removed = await this.api.command(tripId, ERRORS, async () => {
      await this.api.change('delete', '/trips/{tripId}/agenda-entries/{agendaEntryId}', {
        path: { tripId, agendaEntryId: id },
        version: await this.entryVersion(tripId, id),
      });
      return ok(undefined);
    });
    const gone = !removed.ok && removed.error.code === AGENDA_ENTRY_NOT_FOUND.code;
    if (!removed.ok && !gone) return removed;
    this.entries.forget(id);
    this.experiences.forget(
      experienceId(tripId, serializeScheduleItemKey({ kind: 'entry', entryId: id })),
    );
    return ok(undefined);
  };

  updateExperience: UpdateExperience['execute'] = async ({ tripId, itemKey, patch }) => {
    const valid = reviseExperience(emptyExperience(tripId, itemKey, apiMetadata(0)), patch);
    if (!valid.ok) return valid;
    const key = serializeScheduleItemKey(itemKey);
    return this.api.command(tripId, ERRORS, async () => {
      const { version } = await this.experienceSeen(tripId, itemKey);
      const data = await this.api.change('patch', '/trips/{tripId}/experiences/{itemKey}', {
        path: { tripId, itemKey: key },
        version,
        body: {
          ...(patch.done !== undefined ? { done: patch.done } : {}),
          ...(patch.rating !== undefined ? { rating: valid.value.rating } : {}),
          ...(patch.review !== undefined ? { review: valid.value.review } : {}),
        },
      });
      return ok(this.noteExperience(tripId, itemKey, data));
    });
  };

  setPhoto: SetExperiencePhoto['execute'] = async ({ tripId, itemKey, image }) => {
    const sent = await this.files.upload(tripId, 'experience-photo', image);
    if (!sent.ok) return sent;
    const { fileId } = sent.value;
    const key = serializeScheduleItemKey(itemKey);
    return this.api.command(tripId, ERRORS, async () => {
      const { version } = await this.experienceSeen(tripId, itemKey);
      const data = await this.api.change('put', '/trips/{tripId}/experiences/{itemKey}/photo', {
        path: { tripId, itemKey: key },
        version,
        body: { fileId },
      });
      this.files.forget(image);
      return ok(this.noteExperience(tripId, itemKey, data));
    });
  };

  removePhoto: RemoveExperiencePhoto['execute'] = (tripId, itemKey) =>
    this.api.command(tripId, ERRORS, async () => {
      const { version, value } = await this.experienceSeen(tripId, itemKey);
      if (version === null || !value.photo) return ok(undefined);
      const data = await this.api.change('delete', '/trips/{tripId}/experiences/{itemKey}/photo', {
        path: { tripId, itemKey: serializeScheduleItemKey(itemKey) },
        version,
      });
      // Vacía se borra y vuelve sin versión, que parecería más antigua que lo que ya se había visto.
      this.experiences.forget(experienceId(tripId, data.itemKey));
      this.noteExperience(tripId, itemKey, data);
      return ok(undefined);
    });

  private experienceSeen(tripId: TripId, itemKey: ScheduleItemKey) {
    return this.experiences.require(experienceId(tripId, serializeScheduleItemKey(itemKey)), () =>
      this.loadExperience(tripId, itemKey),
    );
  }

  private async entryVersion(tripId: TripId, agendaEntryId: AgendaEntryId): Promise<number> {
    const seen = await this.entries.require(agendaEntryId, async () =>
      this.noteEntry(
        tripId,
        await this.api.read('/trips/{tripId}/agenda-entries/{agendaEntryId}', {
          path: { tripId, agendaEntryId },
        }),
      ),
    );
    return seen.value.meta.version;
  }

  private async loadExperience(tripId: TripId, key: ScheduleItemKey): Promise<Experience> {
    const value = await this.api.read('/trips/{tripId}/experiences/{itemKey}', {
      path: { tripId, itemKey: serializeScheduleItemKey(key) },
    });
    return this.noteExperience(tripId, key, value);
  }

  private noteEntry(tripId: TripId, value: Schemas['AgendaEntry']): AgendaEntry {
    return this.entries.note(value.id, value.version, toEntry(tripId, value));
  }

  private noteExperience(
    tripId: TripId,
    key: ScheduleItemKey,
    value: Schemas['Experience'],
  ): Experience {
    return this.experiences.note(
      experienceId(tripId, value.itemKey),
      value.version,
      toExperience(tripId, key, value),
    );
  }
}

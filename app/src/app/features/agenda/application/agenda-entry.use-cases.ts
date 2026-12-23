import type { Clock } from '@/shared/kernel/application/clock';
import type { FileStorage } from '@/shared/kernel/application/file-storage';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { newMetadata, touch } from '@/shared/kernel/domain/entity-metadata';
import type { AgendaEntryId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import {
  createAgendaEntry,
  reviseAgendaEntry,
  type AgendaEntry,
  type AgendaEntryDraft,
} from '../domain/agenda-entry';
import { AGENDA_ENTRY_NOT_FOUND, persistenceError } from './agenda-errors';
import type { AgendaEntryRepository, ExperienceRepository } from './agenda-repositories';

/** Caso de uso AddAgendaEntry (M09, RN-48): nueva actividad del día. */
export class AddAgendaEntry {
  constructor(
    private readonly entries: AgendaEntryRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    tripId: TripId,
    draft: AgendaEntryDraft,
  ): Promise<Result<AgendaEntry, DomainError>> {
    const created = createAgendaEntry(
      this.ids.next() as AgendaEntryId,
      tripId,
      draft,
      newMetadata(this.clock.now()),
    );
    if (!created.ok) return created;
    try {
      await this.entries.save(created.value);
      return created;
    } catch (error) {
      return err(persistenceError(error));
    }
  }
}

/** Caso de uso UpdateAgendaEntry (M09). */
export class UpdateAgendaEntry {
  constructor(
    private readonly entries: AgendaEntryRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    tripId: TripId,
    id: AgendaEntryId,
    draft: AgendaEntryDraft,
  ): Promise<Result<AgendaEntry, DomainError>> {
    const current = await this.entries.get(id);
    if (!current || current.tripId !== tripId) return err(AGENDA_ENTRY_NOT_FOUND);
    const revised = reviseAgendaEntry(current, draft);
    if (!revised.ok) return revised;
    const next = { ...revised.value, meta: touch(current.meta, this.clock.now()) };
    try {
      await this.entries.save(next);
      return ok(next);
    } catch (error) {
      return err(persistenceError(error));
    }
  }
}

/**
 * Caso de uso RemoveAgendaEntry (RN-52 cambiado por D-21: la presentación confirma antes). A
 * diferencia del legacy, que dejaba el `meta` huérfano, borra también su experiencia y su foto.
 */
export class RemoveAgendaEntry {
  constructor(
    private readonly entries: AgendaEntryRepository,
    private readonly experiences: ExperienceRepository,
    private readonly files: FileStorage,
    private readonly tx: TransactionRunner,
  ) {}

  async execute(tripId: TripId, id: AgendaEntryId): Promise<Result<void, DomainError>> {
    try {
      await this.tx.run(async () => {
        const entry = await this.entries.get(id);
        if (!entry || entry.tripId !== tripId) return;
        const key = { kind: 'entry', entryId: id } as const;
        const experience = await this.experiences.get(tripId, key);
        if (experience?.photo) await this.files.delete(experience.photo.fileId);
        await this.experiences.delete(tripId, key);
        await this.entries.delete(id);
      });
      return ok(undefined);
    } catch (error) {
      return err(persistenceError(error));
    }
  }
}

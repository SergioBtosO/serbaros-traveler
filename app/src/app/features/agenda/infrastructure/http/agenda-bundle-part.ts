import { inject, Injectable } from '@angular/core';
import { AgendaDbTables } from '@/shared/infrastructure/db/agenda-tables';
import { BundlePartReader, type BundlePart } from '@/shared/infrastructure/http/bundle-part';
import type { TripId } from '@/shared/kernel/domain/ids';
import { AgendaEntryRepository, ExperienceRepository } from '../../application/agenda-repositories';
import { ConsumeLegacyAgendaPayload } from '../../application/consume-legacy-agenda.use-case';
import { serializeScheduleItemKey } from '../../domain/schedule-item-key';

/** La agenda de la versión anterior no se puede leer al vuelo: se consume antes, como al abrirla. */
@Injectable()
export class AgendaBundlePart extends BundlePartReader {
  private readonly consume = inject(ConsumeLegacyAgendaPayload);
  private readonly entries = inject(AgendaEntryRepository);
  private readonly experiences = inject(ExperienceRepository);
  private readonly tables = inject(AgendaDbTables);

  async read(tripId: TripId): Promise<BundlePart> {
    const consumed = await this.consume.execute(tripId);
    const [entries, experiences, savedEntries, savedExperiences] = await Promise.all([
      this.entries.listByTrip(tripId),
      this.experiences.listByTrip(tripId),
      this.tables.agendaEntries.where('tripId').equals(tripId).count(),
      this.tables.experiences.where('tripId').equals(tripId).count(),
    ]);
    return {
      data: {
        agendaEntries: entries.map((entry) => ({
          id: entry.id,
          createdAt: entry.meta.createdAt,
          date: entry.date,
          time: entry.time,
          type: entry.type,
          title: entry.title,
          location: entry.location,
          notes: entry.notes,
        })),
        experiences: experiences.map((experience) => ({
          itemKey: serializeScheduleItemKey(experience.itemKey),
          createdAt: experience.meta.createdAt,
          done: experience.done,
          rating: experience.rating,
          review: experience.review,
          photoFileId: null,
        })),
      },
      unreadable:
        savedEntries -
        entries.length +
        savedExperiences -
        experiences.length +
        (consumed.ok ? 0 : 1),
      attachments: experiences.flatMap(({ itemKey, photo }) =>
        photo
          ? [
              {
                purpose: 'experience-photo' as const,
                owner: serializeScheduleItemKey(itemKey),
                file: photo,
                name: '',
              },
            ]
          : [],
      ),
    };
  }
}

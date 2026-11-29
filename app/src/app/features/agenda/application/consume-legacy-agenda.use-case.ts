import type { Clock } from '@/shared/kernel/application/clock';
import type { FileStorage } from '@/shared/kernel/application/file-storage';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { FileMimeType } from '@/shared/kernel/domain/file-ref';
import {
  parseLegacyId,
  type AgendaEntryId,
  type BookingItemId,
  type FileId,
  type TripId,
} from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import {
  AGENDA_ENTRY_TYPES,
  createAgendaEntry,
  parseLocalTime,
  type AgendaEntry,
} from '../domain/agenda-entry';
import {
  emptyExperience,
  isBlankExperience,
  parseRating,
  withPhoto,
  type Experience,
} from '../domain/experience';
import { serializeScheduleItemKey } from '../domain/schedule-item-key';
import type { AgendaMigrationLog } from './agenda-migration-log';
import type { AgendaRouteReader } from './agenda-readers';
import type { AgendaEntryRepository, ExperienceRepository } from './agenda-repositories';
import type { BookingItemsReader } from './booking-items-reader';
import type { LegacyAgendaPayloadReader } from './legacy-agenda-payload-reader';
import {
  decodeLegacyPhoto,
  fingerprint,
  invertIdMap,
  legacyKeyToScheduleKey,
} from './legacy-agenda-mapping';

export const LEGACY_AGENDA_NOT_CONSUMED = domainError(
  'LEGACY_AGENDA_NOT_CONSUMED',
  'No se pudo traer la agenda de la versión anterior; se reintentará',
);

export type LegacyAgendaConsumption =
  | { readonly status: 'none' }
  | { readonly status: 'already' }
  | { readonly status: 'consumed'; readonly counts: Readonly<Record<string, number>> };

interface PendingPhoto {
  readonly fileId: FileId;
  readonly mimeType: FileMimeType;
  readonly blob: Blob;
}

/**
 * Caso de uso ConsumeLegacyAgendaPayload (B1, ADR-005): pasa las entradas y valoraciones del payload
 * legacy pendiente (`trip.agenda`) a `agendaEntries`, `experiences` y `FileStorage`, y lo registra en un
 * `MigrationRecord` propio (`localStorage#agenda-v1`), uno por viaje. Es idempotente: si ya hay
 * registro, no hace nada. **No** borra ni reescribe el payload (el export lo sigue uniendo).
 * - Entradas: id nuevo con `legacyId`; las que no tienen título o fecha válida se cuentan y se saltan.
 * - Claves legacy: se traducen con el `idMap` y la ruta de agenda (`legacyKeyToScheduleKey`); las que
 *   no casan se cuentan como `unresolved`. Si ya existe una experiencia V1 con esa clave, gana la V1.
 * - Fotos: se decodifican antes de abrir la transacción; si `FileStorage` no las acepta, no se escribe
 *   nada y se reintenta la próxima vez (nunca queda nada a medias).
 */
export class ConsumeLegacyAgendaPayload {
  constructor(
    private readonly payloads: LegacyAgendaPayloadReader,
    private readonly log: AgendaMigrationLog,
    private readonly routes: AgendaRouteReader,
    private readonly bookings: BookingItemsReader,
    private readonly entries: AgendaEntryRepository,
    private readonly experiences: ExperienceRepository,
    private readonly files: FileStorage,
    private readonly ids: IdGenerator,
    private readonly tx: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async execute(tripId: TripId): Promise<Result<LegacyAgendaConsumption, DomainError>> {
    try {
      if (await this.log.find(tripId)) return ok({ status: 'already' });
      const payload = await this.payloads.read(tripId);
      const metaKeys = Object.keys(payload?.experiences ?? {});
      if (!payload || (payload.entries.length === 0 && metaKeys.length === 0)) {
        return ok({ status: 'none' });
      }
      const at = this.clock.now();
      const [route, items] = await Promise.all([
        this.routes.get(tripId),
        this.bookings.list(tripId),
      ]);

      const created: AgendaEntry[] = [];
      const idMap: Record<string, string> = {};
      let skipped = 0;
      for (const legacy of payload.entries) {
        const id = this.ids.next() as AgendaEntryId;
        const legacyId = parseLegacyId(String(legacy.id ?? '')) ?? undefined;
        const result = createAgendaEntry(
          id,
          tripId,
          {
            date: String(legacy.date ?? ''),
            time: parseLocalTime(String(legacy.time ?? '')) ?? '',
            type: (AGENDA_ENTRY_TYPES as readonly string[]).includes(legacy.type)
              ? legacy.type
              : 'activity',
            title: String(legacy.title ?? ''),
            location: String(legacy.location ?? ''),
            notes: String(legacy.notes ?? ''),
          },
          newMetadata(at),
          legacyId,
        );
        if (!result.ok) {
          skipped += 1;
          continue;
        }
        created.push(result.value);
        if (legacyId) idMap[id] = legacyId;
      }

      const context = {
        route,
        stopsByLegacyId: invertIdMap(payload.idMap),
        bookingItemsByLegacyId: new Map(
          items.flatMap((item): [string, BookingItemId][] =>
            item.legacyId ? [[item.legacyId, item.id]] : [],
          ),
        ),
        entriesByLegacyId: new Map(
          created.flatMap((e): [string, AgendaEntryId][] =>
            e.legacyId ? [[e.legacyId, e.id]] : [],
          ),
        ),
      };
      const experiences = new Map<string, { experience: Experience; photo: PendingPhoto | null }>();
      let unresolved = 0;
      let photosSkipped = 0;
      for (const [legacyKey, raw] of Object.entries(payload.experiences)) {
        const itemKey = legacyKeyToScheduleKey(legacyKey, context);
        if (!itemKey) {
          unresolved += 1;
          continue;
        }
        const rating = parseRating(Math.round(Number(raw.rating) || 0));
        const experience: Experience = {
          ...emptyExperience(tripId, itemKey, newMetadata(at)),
          done: Boolean(raw.done),
          rating: rating.ok ? rating.value : null,
          review: String(raw.review ?? '').trim(),
        };
        const decoded = raw.photo ? decodeLegacyPhoto(String(raw.photo)) : null;
        if (raw.photo && !decoded) photosSkipped += 1;
        const photo = decoded ? { fileId: this.ids.next() as FileId, ...decoded } : null;
        if (isBlankExperience(experience) && !photo) continue;
        experiences.set(serializeScheduleItemKey(itemKey), { experience, photo });
      }

      return await this.tx.run(async () => {
        if (await this.log.find(tripId)) return ok({ status: 'already' as const });
        // Primero lo que puede fallar por cuota (las fotos) y después los registros: si una foto no
        // cabe, no queda nada escrito aunque el almacén no participe en la transacción.
        const pending: Experience[] = [];
        let kept = 0;
        for (const { experience } of experiences.values()) {
          if (await this.experiences.get(tripId, experience.itemKey)) kept += 1;
          else pending.push(experience);
        }
        let photos = 0;
        const ready: Experience[] = [];
        for (const experience of pending) {
          const photo = experiences.get(serializeScheduleItemKey(experience.itemKey))?.photo;
          if (!photo) {
            ready.push(experience);
            continue;
          }
          ready.push(withPhoto(experience, await this.files.put({ ...photo, tripId })));
          photos += 1;
        }
        for (const entry of created) await this.entries.save(entry);
        for (const experience of ready) await this.experiences.save(experience);
        const counts = {
          entries: created.length,
          experiences: experiences.size - kept,
          photos,
          skipped,
          unresolved,
          photosSkipped,
          kept,
        };
        await this.log.record({
          id: this.ids.next(),
          tripId,
          appliedAt: at,
          checksum: fingerprint({ entries: payload.entries, meta: payload.experiences }),
          counts,
          idMap,
        });
        return ok({ status: 'consumed' as const, counts });
      });
    } catch {
      return err(LEGACY_AGENDA_NOT_CONSUMED);
    }
  }
}

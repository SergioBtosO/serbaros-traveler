import type { FileStorage } from '@/shared/kernel/application/file-storage';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import type {
  AgendaEntryId,
  BookingItemId,
  FileId,
  StopId,
  TripId,
} from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import type { ScheduleItemKey } from '../domain/schedule-item-key';
import type { AgendaMigrationLog } from './agenda-migration-log';
import type { AgendaRouteReader } from './agenda-readers';
import type { AgendaEntryRepository, ExperienceRepository } from './agenda-repositories';

/**
 * Cascadas por viaje de agenda (hexagonal §5), dentro de la transacción de DuplicateTrip o
 * DeleteTrip. Contratos fijados en el arranque de S05; los implementan `CopyTripAgendaWithRepositories`
 * y `RemoveTripAgendaWithRepositories` (TV1-033).
 */

/** Correspondencias de ids que agenda necesita para remapear sus `ScheduleItemKey` al copiar. */
export interface TripCopyMaps {
  readonly stops: ReadonlyMap<StopId, StopId>;
  readonly bookingItems: ReadonlyMap<BookingItemId, BookingItemId>;
}

/** Copia entradas y experiencias con ids nuevos, remapeando las claves con `maps`. */
export abstract class CopyTripAgenda {
  abstract execute(from: TripId, to: TripId, maps: TripCopyMaps, at: Instant): Promise<void>;
}

/** Borra entradas y experiencias del viaje (las fotos las borra `TripScopedDataEraser`). Idempotente. */
export abstract class RemoveTripAgenda {
  abstract execute(tripId: TripId): Promise<void>;
}

/**
 * Copia la agenda al duplicar un viaje. Corre después de copiar el plan y las reservas, así que la ruta
 * de agenda de la copia ya existe. Trayectos y noches solo se copian si son de la ruta de agenda (las
 * de otras rutas no se ven en el calendario); las fotos se duplican en `FileStorage` (solo IndexedDB).
 */
export class CopyTripAgendaWithRepositories extends CopyTripAgenda {
  constructor(
    private readonly entries: AgendaEntryRepository,
    private readonly experiences: ExperienceRepository,
    private readonly routes: AgendaRouteReader,
    private readonly files: FileStorage,
    private readonly ids: IdGenerator,
  ) {
    super();
  }

  async execute(from: TripId, to: TripId, maps: TripCopyMaps, at: Instant): Promise<void> {
    const [sourceRoute, targetRoute] = await Promise.all([
      this.routes.get(from),
      this.routes.get(to),
    ]);
    const entryIds = new Map<AgendaEntryId, AgendaEntryId>();
    for (const entry of await this.entries.listByTrip(from)) {
      const id = this.ids.next() as AgendaEntryId;
      entryIds.set(entry.id, id);
      await this.entries.save({
        id,
        tripId: to,
        date: entry.date,
        time: entry.time,
        type: entry.type,
        title: entry.title,
        location: entry.location,
        notes: entry.notes,
        meta: newMetadata(at),
      });
    }
    const remap = (key: ScheduleItemKey): ScheduleItemKey | null => {
      switch (key.kind) {
        case 'leg':
        case 'night': {
          const stopId = maps.stops.get(key.stopId);
          if (!stopId || !targetRoute || key.routeId !== sourceRoute?.routeId) return null;
          return { ...key, routeId: targetRoute.routeId, stopId };
        }
        case 'booking': {
          const bookingItemId = maps.bookingItems.get(key.bookingItemId);
          return bookingItemId ? { kind: 'booking', bookingItemId } : null;
        }
        case 'entry': {
          const entryId = entryIds.get(key.entryId);
          return entryId ? { kind: 'entry', entryId } : null;
        }
      }
    };
    for (const experience of await this.experiences.listByTrip(from)) {
      const itemKey = remap(experience.itemKey);
      if (!itemKey) continue;
      const photo = experience.photo ? await this.copyPhoto(experience.photo, to) : null;
      await this.experiences.save({
        ...experience,
        tripId: to,
        itemKey,
        photo,
        meta: newMetadata(at),
      });
    }
  }

  private async copyPhoto(photo: FileRef, tripId: TripId): Promise<FileRef | null> {
    const blob = await this.files.get(photo.fileId);
    if (!blob) return null;
    return this.files.put({
      fileId: this.ids.next() as FileId,
      tripId,
      mimeType: photo.mimeType,
      blob,
    });
  }
}

/** Borra entradas, experiencias y el `MigrationRecord` de la agenda del viaje. */
export class RemoveTripAgendaWithRepositories extends RemoveTripAgenda {
  constructor(
    private readonly entries: AgendaEntryRepository,
    private readonly experiences: ExperienceRepository,
    private readonly log: AgendaMigrationLog,
  ) {
    super();
  }

  async execute(tripId: TripId): Promise<void> {
    await this.experiences.deleteByTrip(tripId);
    await this.entries.deleteByTrip(tripId);
    await this.log.removeForTrip(tripId);
  }
}

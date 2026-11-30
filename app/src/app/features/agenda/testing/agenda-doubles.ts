import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import { ImageCompressor, type ImageProfile } from '@/shared/kernel/application/image-compressor';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { AgendaEntryId, BookingItemId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { AgendaMigrationLog, type AgendaMigration } from '../application/agenda-migration-log';
import {
  AgendaRouteReader,
  AgendaTripReader,
  type AgendaRoute,
  type AgendaTrip,
} from '../application/agenda-readers';
import { AgendaEntryRepository, ExperienceRepository } from '../application/agenda-repositories';
import { BookingItemsReader, type AgendaBookingItem } from '../application/booking-items-reader';
import {
  LegacyAgendaPayloadReader,
  type LegacyAgendaPayload,
} from '../application/legacy-agenda-payload-reader';
import type { AgendaEntry } from '../domain/agenda-entry';
import type { Experience } from '../domain/experience';
import { serializeScheduleItemKey, type ScheduleItemKey } from '../domain/schedule-item-key';

/*
 * Dobles en memoria de los puertos de agenda (hexagonal §6: tests de casos de uso sin Angular ni
 * Dexie). Los repositorios aplican el mismo control optimista que los adaptadores Dexie.
 */

export const AT = '2026-11-28T10:00:00.000Z' as Instant;
export const META = newMetadata(AT);

export class InMemoryAgendaEntryRepository extends AgendaEntryRepository {
  readonly rows = new Map<AgendaEntryId, AgendaEntry>();

  async get(id: AgendaEntryId): Promise<AgendaEntry | null> {
    return this.rows.get(id) ?? null;
  }
  async listByTrip(tripId: TripId): Promise<readonly AgendaEntry[]> {
    return [...this.rows.values()]
      .filter((e) => e.tripId === tripId)
      .sort((a, b) => a.date.localeCompare(b.date));
  }
  async save(entry: AgendaEntry): Promise<void> {
    if ((this.rows.get(entry.id)?.meta.version ?? 0) !== entry.meta.version - 1) {
      throw new ConcurrencyConflictError('AgendaEntry', entry.id);
    }
    this.rows.set(entry.id, entry);
  }
  async delete(id: AgendaEntryId): Promise<void> {
    this.rows.delete(id);
  }
  async deleteByTrip(tripId: TripId): Promise<void> {
    for (const [id, e] of this.rows) if (e.tripId === tripId) this.rows.delete(id);
  }
}

export class InMemoryExperienceRepository extends ExperienceRepository {
  readonly rows = new Map<string, Experience>();
  private id = (tripId: TripId, key: ScheduleItemKey) =>
    `${tripId}|${serializeScheduleItemKey(key)}`;

  async get(tripId: TripId, key: ScheduleItemKey): Promise<Experience | null> {
    return this.rows.get(this.id(tripId, key)) ?? null;
  }
  async listByTrip(tripId: TripId): Promise<readonly Experience[]> {
    return [...this.rows.values()].filter((e) => e.tripId === tripId);
  }
  async save(experience: Experience): Promise<void> {
    const id = this.id(experience.tripId, experience.itemKey);
    if ((this.rows.get(id)?.meta.version ?? 0) !== experience.meta.version - 1) {
      throw new ConcurrencyConflictError('Experience', id);
    }
    this.rows.set(id, experience);
  }
  async delete(tripId: TripId, key: ScheduleItemKey): Promise<void> {
    this.rows.delete(this.id(tripId, key));
  }
  async deleteByTrip(tripId: TripId): Promise<void> {
    for (const [id, e] of this.rows) if (e.tripId === tripId) this.rows.delete(id);
  }
}

export class InMemoryAgendaMigrationLog extends AgendaMigrationLog {
  readonly rows = new Map<TripId, AgendaMigration>();
  async find(tripId: TripId): Promise<AgendaMigration | null> {
    return this.rows.get(tripId) ?? null;
  }
  async record(migration: AgendaMigration): Promise<void> {
    this.rows.set(migration.tripId, migration);
  }
  async removeForTrip(tripId: TripId): Promise<void> {
    this.rows.delete(tripId);
  }
}

export class FakeAgendaTripReader extends AgendaTripReader {
  readonly trips = new Map<TripId, AgendaTrip>();
  async get(tripId: TripId): Promise<AgendaTrip | null> {
    return this.trips.get(tripId) ?? null;
  }
}

export class FakeAgendaRouteReader extends AgendaRouteReader {
  readonly routes = new Map<TripId, AgendaRoute>();
  async get(tripId: TripId): Promise<AgendaRoute | null> {
    return this.routes.get(tripId) ?? null;
  }
}

/** Doble de las partidas de bookings (el adaptador real depende de la fase 2 de bookings). */
export class FakeBookingItemsReader extends BookingItemsReader {
  readonly items = new Map<TripId, AgendaBookingItem[]>();
  async list(tripId: TripId): Promise<readonly AgendaBookingItem[]> {
    return this.items.get(tripId) ?? [];
  }
}

export class FakeLegacyAgendaPayloadReader extends LegacyAgendaPayloadReader {
  readonly payloads = new Map<TripId, LegacyAgendaPayload>();
  reads = 0;
  async read(tripId: TripId): Promise<LegacyAgendaPayload | null> {
    this.reads += 1;
    return this.payloads.get(tripId) ?? null;
  }
}

/** Compresor de prueba: devuelve un JPEG de 3 bytes y recuerda el perfil pedido. */
export class FakeImageCompressor extends ImageCompressor {
  readonly profiles: ImageProfile[] = [];
  fail = false;
  /** Si se fija, `compress` lo lanza tal cual (p. ej. un error con `code` de `FileStorageError`). */
  failWith: unknown = null;
  async compress(_image: Blob, profile: ImageProfile): Promise<Blob> {
    if (this.failWith) throw this.failWith;
    if (this.fail) throw new Error('canvas');
    this.profiles.push(profile);
    return new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
  }
}

export function bookingItem(id: string, extra: Partial<AgendaBookingItem> = {}): AgendaBookingItem {
  return {
    id: id as BookingItemId,
    category: 'lodging',
    title: `Partida ${id}`,
    status: 'pending',
    location: '',
    routeStopRef: null,
    startDate: null,
    endDate: null,
    legacyId: null,
    ...extra,
  };
}

export function agendaRoute(routeId: string, stops: [string, string, number][]): AgendaRoute {
  return {
    routeId: routeId as AgendaRoute['routeId'],
    routeName: 'Ruta principal',
    stops: stops.map(([id, name, nights]) => ({
      id: id as StopId,
      name,
      nights,
      connectedFromPrev: true,
      transportFromPrev: 'train',
    })),
  };
}

export function agendaTrip(
  tripId: TripId,
  startDate: string | null,
  endDate: string | null = null,
): AgendaTrip {
  return {
    tripId,
    title: 'Portugal',
    startDate: startDate as LocalDate | null,
    endDate: endDate as LocalDate | null,
  };
}

import type { AgendaEntryId, TripId } from '@/shared/kernel/domain/ids';
import type { AgendaEntry } from '../domain/agenda-entry';
import type { Experience } from '../domain/experience';
import type { ScheduleItemKey } from '../domain/schedule-item-key';

/**
 * Puerto de salida de la raíz AgendaEntry (hexagonal §4). Adaptador V1: `DexieAgendaEntryRepository`
 * (tabla `agendaEntries`). `save` aplica el control optimista (O2): lo guardado debe tener
 * `meta.version − 1` (o no existir si es 1); si no, lanza `ConcurrencyConflictError`.
 */
export abstract class AgendaEntryRepository {
  abstract get(id: AgendaEntryId): Promise<AgendaEntry | null>;
  /** Ordenadas por fecha. Un registro ilegible se omite. */
  abstract listByTrip(tripId: TripId): Promise<readonly AgendaEntry[]>;
  abstract save(entry: AgendaEntry): Promise<void>;
  /** Borrado físico. Idempotente. */
  abstract delete(id: AgendaEntryId): Promise<void>;
  abstract deleteByTrip(tripId: TripId): Promise<void>;
}

/** Puerto de salida de la raíz Experience (clave `[tripId+itemKey]`). Mismo control optimista. */
export abstract class ExperienceRepository {
  abstract get(tripId: TripId, key: ScheduleItemKey): Promise<Experience | null>;
  abstract listByTrip(tripId: TripId): Promise<readonly Experience[]>;
  abstract save(experience: Experience): Promise<void>;
  /** Borrado físico. Idempotente. */
  abstract delete(tripId: TripId, key: ScheduleItemKey): Promise<void>;
  abstract deleteByTrip(tripId: TripId): Promise<void>;
}

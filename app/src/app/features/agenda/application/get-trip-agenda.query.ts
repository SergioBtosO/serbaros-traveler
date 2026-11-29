import type { Clock } from '@/shared/kernel/application/clock';
import type { TripId } from '@/shared/kernel/domain/ids';
import { agendaProgress, type AgendaProgress } from '../domain/agenda-progress';
import type { AgendaEntry } from '../domain/agenda-entry';
import type { Experience } from '../domain/experience';
import { buildSchedule, type Schedule } from '../domain/schedule-builder';
import { serializeScheduleItemKey } from '../domain/schedule-item-key';
import type { AgendaEntryRepository, ExperienceRepository } from './agenda-repositories';
import type { AgendaRouteReader, AgendaTrip, AgendaTripReader } from './agenda-readers';
import type { BookingItemsReader } from './booking-items-reader';

/** La agenda de un viaje lista para pintar (P21–P24). */
export interface TripAgenda {
  readonly trip: AgendaTrip;
  readonly routeName: string | null;
  readonly stops: number;
  readonly schedule: Schedule;
  readonly entries: readonly AgendaEntry[];
  /** Por `ScheduleItemKey` serializada. */
  readonly experiences: ReadonlyMap<string, Experience>;
  readonly progress: AgendaProgress;
}

/**
 * Consulta GetTripAgendaQuery: cruza el viaje, la ruta de agenda, las partidas de Reservas, las
 * entradas y las experiencias con `ScheduleBuilder`. Es derivada: no guarda nada. `null` si el viaje
 * no existe.
 */
export class GetTripAgendaQuery {
  constructor(
    private readonly trips: AgendaTripReader,
    private readonly routes: AgendaRouteReader,
    private readonly bookings: BookingItemsReader,
    private readonly entries: AgendaEntryRepository,
    private readonly experiences: ExperienceRepository,
    private readonly clock: Clock,
  ) {}

  async execute(tripId: TripId): Promise<TripAgenda | null> {
    const trip = await this.trips.get(tripId);
    if (!trip) return null;
    const [route, bookings, entries, experiences] = await Promise.all([
      this.routes.get(tripId),
      this.bookings.list(tripId),
      this.entries.listByTrip(tripId),
      this.experiences.listByTrip(tripId),
    ]);
    const schedule = buildSchedule({
      tripStart: trip.startDate,
      tripEnd: trip.endDate,
      today: this.clock.today(),
      route,
      bookings,
      entries,
    });
    const byKey = new Map(experiences.map((e) => [serializeScheduleItemKey(e.itemKey), e]));
    return {
      trip,
      routeName: route?.routeName ?? null,
      stops: route?.stops.length ?? 0,
      schedule,
      entries,
      experiences: byKey,
      progress: agendaProgress(schedule, byKey),
    };
  }
}

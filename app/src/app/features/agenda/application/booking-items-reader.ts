import type { BookingItemId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { LocalDate } from '@/shared/kernel/domain/time';

/** Partida vista desde la agenda (sin importes ni localizador). */
export interface AgendaBookingItem {
  readonly id: BookingItemId;
  /** `lodging | transport | activities | food | other`. */
  readonly category: string;
  readonly title: string;
  /** `pending | reserved | paid`. */
  readonly status: string;
  readonly location: string;
  /** Parada de la ruta de agenda a la que pertenece. Si falta, la agenda cae a `location` con aviso. */
  readonly routeStopRef: StopId | null;
  readonly startDate: LocalDate | null;
  readonly endDate: LocalDate | null;
}

/**
 * Puerto de salida de agenda: partidas del viaje para el calendario (`ScheduleBuilder`, RN-47).
 * Adaptador: ACL sobre `ListScheduleBookingItemsQuery` de la public-api de bookings.
 */
export abstract class BookingItemsReader {
  abstract list(tripId: TripId): Promise<readonly AgendaBookingItem[]>;
}

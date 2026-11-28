import type { BookingItemId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type { BookingCategory, BookingStatus } from '../domain/booking-vocabulary';

/**
 * Lo que Agenda necesita de una partida para colocarla en el calendario (domain-model §4.4). El cruce
 * con la ruta es por `routeStopRef` (id de parada); `location` solo sirve de fallback legacy, con aviso
 * (01 §9.9). Sin datos sensibles: ni `code` ni importes.
 */
export interface ScheduleBookingItem {
  readonly id: BookingItemId;
  readonly category: BookingCategory;
  readonly title: string;
  readonly status: BookingStatus;
  readonly location: string;
  readonly routeStopRef: StopId | null;
  readonly startDate: LocalDate | null;
  readonly endDate: LocalDate | null;
}

/**
 * Consulta ListScheduleBookingItemsQuery: las partidas de un viaje para la agenda. Contrato fijado en
 * el arranque de S05; hasta la fase 2 lo implementa `NullListScheduleBookingItemsQuery` (`[]`).
 */
export abstract class ListScheduleBookingItemsQuery {
  abstract execute(tripId: TripId): Promise<readonly ScheduleBookingItem[]>;
}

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
  /**
   * Id legacy (`bki_…`) si la partida viene del payload legacy: Agenda traduce con él sus claves
   * `bk_<id legacy>` a `booking:<id>` (B1). Opcional y compatible con el contrato del arranque.
   */
  readonly legacyId?: string;
}

/**
 * Consulta ListScheduleBookingItemsQuery: las partidas de un viaje para la agenda. Contrato fijado en
 * el arranque de S05; lo implementa `WorkspaceScheduleBookingItemsQuery` (incluye las del payload
 * legacy aún sin consumir, con el mismo id que tendrán al consumirlo).
 */
export abstract class ListScheduleBookingItemsQuery {
  abstract execute(tripId: TripId): Promise<readonly ScheduleBookingItem[]>;
}

import type { TripId } from '@/shared/kernel/domain/ids';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type { ScheduleRoute } from '../domain/schedule-builder';

/** Lo que la agenda necesita del viaje: título y fechas (sin integrantes ni PII). */
export interface AgendaTrip {
  readonly tripId: TripId;
  readonly title: string;
  readonly startDate: LocalDate | null;
  readonly endDate: LocalDate | null;
}

/** Puerto de salida: el viaje. Adaptador: ACL sobre `GetTripQuery` de la public-api de trips. */
export abstract class AgendaTripReader {
  abstract get(tripId: TripId): Promise<AgendaTrip | null>;
}

/** La ruta de agenda (C2) con el nombre, para el calendario. */
export interface AgendaRoute extends ScheduleRoute {
  readonly routeName: string;
}

/**
 * Puerto de salida: la ruta de agenda. Adaptador: ACL sobre `GetAgendaRoutePlanQuery` de planning.
 * `null` si el viaje aún no tiene plan.
 */
export abstract class AgendaRouteReader {
  abstract get(tripId: TripId): Promise<AgendaRoute | null>;
}

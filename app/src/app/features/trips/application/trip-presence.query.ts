import type { MemberId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type { MemberStatus } from '../domain/member';
import { routePresence, type RouteStopRef } from '../domain/traveler-span';
import type { Trip } from '../domain/trip';

/** Integrante para Reservas: sin PII (ni documento, ni teléfono, ni correo). */
export interface PresenceMember {
  readonly id: MemberId;
  readonly name: string;
  readonly status: MemberStatus;
  readonly color: string;
}

/** Integrantes, mínimo y fechas del viaje, y quién está en cada parada de la ruta dada (D-01, D-18). */
export interface TripPresence {
  readonly tripId: TripId;
  readonly membersMin: number;
  readonly startDate: LocalDate | null;
  readonly endDate: LocalDate | null;
  readonly members: readonly PresenceMember[];
  /** Por parada, los integrantes activos cuyo tramo la incluye (legacy `getRoutePresence`). */
  readonly presence: ReadonlyMap<StopId, readonly MemberId[]>;
}

/** Lo único que la consulta necesita leer (lo cumple `GetTripQuery`). */
export interface TripSource {
  execute(tripId: TripId): Promise<Trip | null>;
}

/**
 * Consulta GetTripPresenceQuery (S05): para Reservas (generar partidas y repartir, RN-42, D-18). Las
 * paradas las da quien pregunta (la ruta de agenda de planning), en orden. `null` si el viaje no existe.
 */
export class GetTripPresenceQuery {
  constructor(private readonly trips: TripSource) {}

  async execute(tripId: TripId, stops: readonly RouteStopRef[]): Promise<TripPresence | null> {
    const trip = await this.trips.execute(tripId);
    if (!trip) return null;
    return {
      tripId,
      membersMin: trip.definition.membersMin,
      startDate: trip.definition.dates.start,
      endDate: trip.definition.dates.end,
      members: trip.members.map((m) => ({
        id: m.id,
        name: m.name,
        status: m.status,
        color: m.color,
      })),
      presence: routePresence(trip.members, trip.origins, stops),
    };
  }
}

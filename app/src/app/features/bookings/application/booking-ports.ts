import type { BookingItemId, MemberId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type { BookingGate } from '../domain/booking-gate';
import type { BookingItem } from '../domain/booking-item';
import type { BookingMember } from '../domain/booking-people';
import type { BookingRoutePlan } from '../domain/route-to-booking-sync';

/** Puerto de salida de la raíz BookingGate (clave `tripId`). Control optimista por `meta.version` (O2). */
export abstract class BookingGateRepository {
  abstract get(tripId: TripId): Promise<BookingGate | null>;
  /** Lanza `ConcurrencyConflictError` si lo guardado no es `meta.version − 1`. */
  abstract save(gate: BookingGate): Promise<void>;
  /** Borrado físico. Idempotente. */
  abstract delete(tripId: TripId): Promise<void>;
}

/** Puerto de salida de la raíz BookingItem. Mismo contrato de concurrencia. */
export abstract class BookingItemRepository {
  /** Partidas del viaje, en orden de alta. */
  abstract listByTrip(tripId: TripId): Promise<readonly BookingItem[]>;
  abstract save(item: BookingItem): Promise<void>;
  abstract delete(id: BookingItemId): Promise<void>;
  abstract deleteByTrip(tripId: TripId): Promise<void>;
}

/** Puerto de salida: la ruta de agenda con la estimación por persona (ACL sobre planning). */
export abstract class BookingRouteReader {
  abstract read(tripId: TripId): Promise<BookingRoutePlan | null>;
}

/** Integrante tal como lo pinta Reservas (sin PII: nombre y color). */
export interface BookingTripMember extends BookingMember {
  readonly name: string;
  readonly color: string;
}

/** Lo que Reservas lee del viaje: integrantes, mínimo, fechas y presencia por parada. */
export interface BookingTripContext {
  readonly members: readonly BookingTripMember[];
  readonly membersMin: number;
  readonly startDate: LocalDate | null;
  readonly endDate: LocalDate | null;
  readonly presence: ReadonlyMap<StopId, readonly MemberId[]>;
}

/** Puerto de salida: integrantes y presencia en las paradas dadas (ACL sobre trips, D-01/D-18). */
export abstract class BookingTripReader {
  abstract read(
    tripId: TripId,
    stops: readonly { readonly id: StopId; readonly name: string }[],
  ): Promise<BookingTripContext | null>;
}

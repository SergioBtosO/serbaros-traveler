import type { TripId } from '@/shared/kernel/domain/ids';

/** Partida tal como la guardó el legacy (`trip.booking.items[]`, l. 9513-9575 y 11250-11264). */
export interface LegacyBookingItem {
  readonly id: string;
  readonly sourceId?: string;
  readonly routeStopId?: string;
  readonly category: string;
  readonly title: string;
  readonly location: string;
  readonly code: string;
  readonly url: string;
  readonly notes: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly status: string;
  readonly cost: number;
  readonly currency: string;
  /** Id legacy de integrante, `__fund__` o `""`. */
  readonly payerId: string;
  readonly participantIds: readonly string[];
  readonly autoParticipants?: boolean;
  readonly participantsManual?: boolean;
}

/**
 * Lo que bookings consume del payload legacy pendiente de un viaje (ADR-005, B1 opción A): la puerta,
 * el checklist y las partidas. Pagos, fondo y subgrupos son de finance (S06) y trips.
 * `idMap` es `id nuevo → id legacy` (ADR-019), para traducir paradas e integrantes.
 */
export interface LegacyBookingPayload {
  readonly tripId: TripId;
  readonly approved: boolean;
  readonly routeApproved: boolean;
  readonly budgetApproved: boolean;
  readonly membersConfirmed: boolean;
  readonly checklist: readonly {
    readonly id: string;
    readonly text: string;
    readonly done: boolean;
  }[];
  readonly items: readonly LegacyBookingItem[];
  readonly idMap: Readonly<Record<string, string>>;
}

/**
 * Puerto de salida: lectura del payload legacy de reservas (B1). Adaptador: ACL sobre
 * `GetPendingTripPayloadQuery` de data-portability. Consumirlo (convertir a BookingGate y BookingItem
 * con su propio `MigrationRecord`, `sourceKey: 'localStorage#booking-v1'`) es de la fase 2.
 */
export abstract class LegacyBookingPayloadReader {
  abstract read(tripId: TripId): Promise<LegacyBookingPayload | null>;
}

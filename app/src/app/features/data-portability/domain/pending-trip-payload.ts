import type {
  LegacyTrace,
  PortableAgenda,
  PortableBooking,
  PortableHistoryEntry,
  PortableTrip,
} from './portable-trip';

/**
 * Payload pendiente de un viaje (B1, decisión del PO, opción A).
 *
 * El modelo V1 de S03 solo tiene `Trip` y `TripPlan`. Lo que aún no tiene dueño en V1 (reservas, pagos,
 * aportes, subgrupos, checklist, agenda y experiencias, bitácora y la portada) se guarda **por viaje**
 * en una tabla propia (`legacyPayloads`), en la misma transacción que `Trip`/`TripPlan` y el
 * `MigrationRecord`. Así la migración no pierde nada aunque esas features lleguen en S05 y S06, y
 * cada una lo consumirá con su propio `MigrationRecord` (p. ej. `sourceKey: 'localStorage#booking-v1'`).
 * La portada queda aquí hasta que exista `FileStorage` (ADR-017).
 */
export const PENDING_PAYLOAD_VERSION = 1;

export interface PendingTripPayload {
  /** Id V1 (UUID) del viaje al que pertenece. */
  readonly tripId: string;
  readonly payloadVersion: typeof PENDING_PAYLOAD_VERSION;
  /** Aprobaciones, partidas, pagos, fondo y aportes, subgrupos y checklist (S05, S06). */
  readonly booking: PortableBooking;
  /** Entradas y experiencias de la agenda (S05). */
  readonly agenda: PortableAgenda;
  /** Bitácora (RN-10). */
  readonly history: readonly PortableHistoryEntry[];
  /** Data URL de la portada o `""` (ADR-017: pasará a `FileStorage`). */
  readonly coverImage: string;
  /** Traza completa al legacy (`id` original e `idMap` de todo el viaje), si el viaje viene de él. */
  readonly legacy?: LegacyTrace;
}

const EMPTY_BOOKING: PortableBooking = {
  approved: false,
  routeApproved: false,
  budgetApproved: false,
  membersConfirmed: false,
  items: [],
  payments: [],
  fund: { closed: false, contributions: [] },
  subgroups: [],
  checklist: [],
};

/**
 * Separa un viaje portable en lo que V1 ya guarda (`core`: definición, integrantes, orígenes y plan)
 * y el payload pendiente. `mergePendingPayload(core, pending)` devuelve exactamente el viaje original.
 */
export function splitPendingPayload(trip: PortableTrip): {
  core: PortableTrip;
  pending: PendingTripPayload;
} {
  return {
    core: {
      ...trip,
      tripMeta: { ...trip.tripMeta, coverImage: '' },
      booking: EMPTY_BOOKING,
      agenda: { entries: [], meta: {} },
      history: [],
    },
    pending: {
      tripId: trip.id,
      payloadVersion: PENDING_PAYLOAD_VERSION,
      booking: trip.booking,
      agenda: trip.agenda,
      history: trip.history,
      coverImage: trip.tripMeta.coverImage,
      ...(trip.legacy ? { legacy: trip.legacy } : {}),
    },
  };
}

/** Vuelve a unir el núcleo V1 y el payload pendiente (para exportar, restaurar y verificar). */
export function mergePendingPayload(
  core: PortableTrip,
  pending: PendingTripPayload | null,
): PortableTrip {
  if (!pending) return core;
  if (pending.tripId !== core.id) throw new Error('El payload pendiente es de otro viaje');
  return {
    ...core,
    tripMeta: { ...core.tripMeta, coverImage: pending.coverImage },
    booking: pending.booking,
    agenda: pending.agenda,
    history: pending.history,
    ...(pending.legacy ? { legacy: pending.legacy } : {}),
  };
}

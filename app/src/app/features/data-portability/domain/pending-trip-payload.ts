import { remapUuids } from './native-sections';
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

/** ¿Lleva el payload algo que guardar (reservas, agenda, bitácora, portada o traza legacy)? */
export function pendingHasContent(p: PendingTripPayload): boolean {
  return (
    p.booking.items.length > 0 ||
    p.booking.payments.length > 0 ||
    p.booking.fund.contributions.length > 0 ||
    p.booking.subgroups.length > 0 ||
    p.booking.checklist.length > 0 ||
    p.booking.approved ||
    p.booking.routeApproved ||
    p.booking.budgetApproved ||
    p.booking.membersConfirmed ||
    p.booking.fund.closed ||
    p.agenda.entries.length > 0 ||
    Object.keys(p.agenda.meta).length > 0 ||
    p.history.length > 0 ||
    p.coverImage !== '' ||
    p.legacy !== undefined
  );
}

/**
 * Payload pendiente de la copia de un viaje (`DuplicateTrip`, deuda de S05). Lleva lo que ninguna
 * feature ha consumido todavía y nada de lo consumido, que la copia ya tiene en sus tablas:
 * - reservas: sin aprobaciones, partidas ni checklist si la copia ya tiene puerta (`parts.booking`);
 * - agenda: vacía si el original ya la consumió (`parts.agenda`); si no, entera, y la copia la
 *   consumirá con su propio `MigrationRecord` al abrir Agenda;
 * - pagos, fondo y subgrupos, siempre y en bruto (los consume finance en S06); la portada legacy, tal
 *   cual. La bitácora no: la copia empieza la suya.
 *
 * Los ids que la copia renueva (`ids`: viaje, paradas, integrantes, orígenes y grupos) se reescriben en
 * todo el payload, también en las claves de `agenda.meta` y de la traza `legacy.idMap`, para que las
 * features resuelvan las referencias contra la copia. Los ids propios del payload (partidas, pagos,
 * aportes, subgrupos, checklist y entradas) reciben UUID nuevos de `fresh`, siempre el mismo para el
 * mismo id: así ninguna feature que los use como clave (finance en S06) choca entre original y copia.
 * La traza lleva como id el de la copia: no casa con el viaje legacy original al importar, pero sí
 * consigo misma, como cualquier viaje de V1 sin traza.
 */
export function copyPendingPayload(
  payload: PendingTripPayload,
  to: string,
  ids: ReadonlyMap<string, string>,
  parts: { readonly booking: boolean; readonly agenda: boolean },
  fresh: () => string,
): PendingTripPayload {
  const known = new Map([...ids].map(([from, next]) => [from.toLowerCase(), next]));
  const b = payload.booking;
  const own = new Set(
    [
      ...b.items.map((i) => i.id),
      ...b.payments.map((p) => p.id),
      ...b.fund.contributions.map((c) => c.id),
      ...b.subgroups.map((g) => g.id),
      ...b.checklist.map((c) => c.id),
      ...payload.agenda.entries.map((e) => e.id),
    ].map((id) => id.toLowerCase()),
  );
  const remap = <T>(value: T): T => remapUuids(value, known, fresh, own);
  const booking: PortableBooking = parts.booking
    ? {
        ...payload.booking,
        approved: false,
        routeApproved: false,
        budgetApproved: false,
        membersConfirmed: false,
        items: [],
        checklist: [],
      }
    : payload.booking;
  return {
    tripId: to,
    payloadVersion: PENDING_PAYLOAD_VERSION,
    booking: remap(booking),
    agenda: parts.agenda ? { entries: [], meta: {} } : remap(payload.agenda),
    history: [],
    coverImage: payload.coverImage,
    ...(payload.legacy ? { legacy: { id: to, idMap: remap(payload.legacy.idMap) } } : {}),
  };
}

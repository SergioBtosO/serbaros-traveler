import type { Id } from './id';

/**
 * IDs de las entidades de viaje (TVA-006, ADR-019). Viven en el kernel porque cruzan contextos:
 * `TripPlan` usa `TripId` como id y `Member` referencia paradas por `StopId` (C11).
 * Todos son UUID generados en el cliente por `IdGenerator`. Nunca se reutiliza un id legacy.
 */
export type TripId = Id<'Trip'>;
export type MemberId = Id<'Member'>;
export type OriginId = Id<'Origin'>;
export type GroupId = Id<'Group'>;
export type RouteId = Id<'Route'>;
export type StopId = Id<'Stop'>;
/** Partida de Booking (reserva y gasto a la vez, C3). La citan Agenda (`ScheduleItemKey`) y Finance. */
export type BookingItemId = Id<'BookingItem'>;
/** Entrada propia de la agenda (RN-48). La cita `ScheduleItemKey`. */
export type AgendaEntryId = Id<'AgendaEntry'>;
/** Fichero del almacén de adjuntos (ADR-017). */
export type FileId = Id<'File'>;
/**
 * Perfil del Viajero (`TravelerProfile`). Es estructuralmente el mismo tipo que `TravelerId` de
 * `features/profile`: se repite aquí para que `Member.travelerProfileId` no importe otra feature.
 */
export type TravelerProfileId = Id<'Traveler'>;

/**
 * Id original del legacy (`trip_…`, `trv_…`, `stop_…`, `vjr_…`). Se guarda aparte solo para trazar
 * la migración y el `idMap` (ADR-019). No es una identidad: nunca se usa como clave ni como referencia.
 */
export type LegacyId = string & { readonly __brand: 'LegacyId' };

export function parseLegacyId(value: string): LegacyId | null {
  const trimmed = value.trim();
  return trimmed ? (trimmed as LegacyId) : null;
}

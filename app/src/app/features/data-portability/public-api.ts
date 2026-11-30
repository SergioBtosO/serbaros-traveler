/**
 * Contrato público de data-portability para otras features (DR-07). Solo se usa desde su
 * infrastructure o sus *.providers.ts (adaptadores ACL).
 * - bookings y agenda (S05), finance (S06): GetPendingTripPayloadQuery, el payload legacy pendiente
 *   de cada viaje (B1, ADR-005).
 * - trips (S06): CopyPendingTripPayload, la copia de ese payload al duplicar un viaje.
 */
export { GetPendingTripPayloadQuery } from './application/pending-trip-payload.query';
export { CopyPendingTripPayload } from './application/copy-pending-trip-payload.use-case';
export type { PendingTripPayload } from './domain/pending-trip-payload';
export type {
  LegacyTrace,
  PortableAgenda,
  PortableAgendaEntry,
  PortableBooking,
  PortableBookingItem,
  PortableExperience,
} from './domain/portable-trip';

/**
 * Contrato público de bookings para otras features (DR-07). Solo se usa desde su infrastructure o
 * sus *.providers.ts (adaptadores ACL).
 * - agenda: ListScheduleBookingItemsQuery (partidas en el calendario, cruce por `routeStopRef`).
 * - trips: HasMemberBookingsQuery (MemberReferences, D-16), CopyTripBookings y RemoveTripBookings
 *   (TripDependents, en las cascadas de DuplicateTrip y DeleteTrip).
 * - notifications y planning: GetBookingSummariesQuery (reservas pendientes, RN-66; ¿hay trabajo?, D-43).
 * - finance (S06): ExpenseSource se añadirá aquí.
 */
export type { BookingCategory, BookingStatus } from './domain/booking-vocabulary';
export {
  GetBookingSummariesQuery,
  type BookingSummary,
} from './application/booking-summaries.query';
export {
  ListScheduleBookingItemsQuery,
  type ScheduleBookingItem,
} from './application/schedule-booking-items.query';
export { HasMemberBookingsQuery } from './application/member-booking-references.query';
export { CopyTripBookings, RemoveTripBookings } from './application/trip-bookings.use-cases';

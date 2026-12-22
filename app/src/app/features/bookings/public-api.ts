/**
 * Contrato público de bookings para otras features (DR-07). Solo se usa desde su infrastructure o
 * sus *.providers.ts (adaptadores ACL).
 * - agenda: ListScheduleBookingItemsQuery (partidas en el calendario, cruce por `routeStopRef`).
 * - trips: HasMemberBookingsQuery (MemberReferences, D-16), CopyTripBookings y RemoveTripBookings
 *   (TripDependents, en las cascadas de DuplicateTrip y DeleteTrip).
 * - notifications y planning: GetBookingSummariesQuery (reservas pendientes, RN-66; ¿hay trabajo?, D-43).
 * - data-portability: ExportTripBookings y RestoreTripBookings (respaldo nativo v6, adenda S05 de
 *   ADR-005).
 * - finance (S06): ListTripExpensesQuery, las partidas como gastos para el ACL `BookingItem → Expense`
 *   (C3, D-14, D-18).
 */
export type { BookingCategory, BookingDirection, BookingStatus } from './domain/booking-vocabulary';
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
export {
  ExportTripBookings,
  InvalidPortableBookingsError,
  PORTABLE_BOOKINGS_SCHEMA,
  RestoreTripBookings,
  type PortableBookingGateRecord,
  type PortableBookingItemRecord,
  type PortableTripBookings,
} from './application/trip-bookings-portability';
export {
  CreateBookingExpense,
  type CreateBookingExpenseCommand,
  type QuickExpensePayer,
} from './application/create-booking-expense.use-case';
export {
  ListTripExpensesQuery,
  type TripExpense,
  type TripExpensePayer,
  type TripExpenses,
} from './application/trip-expenses.query';

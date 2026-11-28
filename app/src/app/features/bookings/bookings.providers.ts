import {
  type EnvironmentProviders,
  makeEnvironmentProviders,
  provideEnvironmentInitializer,
} from '@angular/core';
import { GetBookingSummariesQuery } from './application/booking-summaries.query';
import { InvalidateRouteApproval } from './application/invalidate-route-approval.use-case';
import { LegacyBookingPayloadReader } from './application/legacy-booking-payload-reader';
import { HasMemberBookingsQuery } from './application/member-booking-references.query';
import { ListScheduleBookingItemsQuery } from './application/schedule-booking-items.query';
import { CopyTripBookings, RemoveTripBookings } from './application/trip-bookings.use-cases';
import { PendingPayloadBookingReader } from './infrastructure/acl/pending-payload-booking-reader';
import { subscribeBookingsToAgendaRouteChanged } from './infrastructure/events/agenda-route-changed.subscriber';
import {
  NullCopyTripBookings,
  NullGetBookingSummariesQuery,
  NullHasMemberBookingsQuery,
  NullInvalidateRouteApproval,
  NullListScheduleBookingItemsQuery,
  NullRemoveTripBookings,
} from './infrastructure/null/null-bookings-contracts';

/**
 * Composición DI de bookings (arranque de S05). Va en el inyector diferido del shell (ADR-023). La
 * fase 2 añade `BookingGateRepository`, `BookingItemRepository` (Dexie) y los casos de uso, y cambia
 * los adaptadores nulos por las implementaciones reales sin tocar los tokens.
 */
export function provideBookingsFeature(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: LegacyBookingPayloadReader, useClass: PendingPayloadBookingReader },
    { provide: GetBookingSummariesQuery, useClass: NullGetBookingSummariesQuery },
    { provide: ListScheduleBookingItemsQuery, useClass: NullListScheduleBookingItemsQuery },
    { provide: HasMemberBookingsQuery, useClass: NullHasMemberBookingsQuery },
    { provide: CopyTripBookings, useClass: NullCopyTripBookings },
    { provide: RemoveTripBookings, useClass: NullRemoveTripBookings },
    { provide: InvalidateRouteApproval, useClass: NullInvalidateRouteApproval },
    provideEnvironmentInitializer(subscribeBookingsToAgendaRouteChanged),
  ]);
}

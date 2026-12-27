import { AccountApi } from '@/shared/infrastructure/http/account-api';
import { AccountFiles } from '@/shared/infrastructure/http/account-files';
import {
  commandRoute,
  portRoute,
  viewRoute,
  withAccount,
  type FeatureAccount,
} from '@/shared/infrastructure/http/account-routing';
import { BookingGateRepository, BookingItemRepository } from './application/booking-ports';
import {
  ApproveBookingGate,
  CycleBookingStatus,
  DeleteBookingItem,
  GetBookingReceipt,
  ReopenBookingGate,
  SaveBookingItem,
  SetGateCheck,
  SyncRouteBookings,
  UpdateChecklist,
} from './application/booking.use-cases';
import { CreateBookingExpense } from './application/create-booking-expense.use-case';
import { InvalidateRouteApproval } from './application/invalidate-route-approval.use-case';
import { LegacyBookingPayloadReader } from './application/legacy-booking-payload-reader';
import { CopyTripBookings, RemoveTripBookings } from './application/trip-bookings.use-cases';
import { AccountBookingsApi } from './infrastructure/http/account-bookings-api';

/**
 * Reservas de los viajes de la cuenta (TV2-011). Se componen en `core/shell/shell-features.providers.ts`.
 */
export const BOOKINGS_ACCOUNT: FeatureAccount = {
  providers: [
    {
      provide: AccountBookingsApi,
      useFactory: (api: AccountApi, files: AccountFiles) => new AccountBookingsApi(api, files),
      deps: [AccountApi, AccountFiles],
    },
  ],
  routes: [
    portRoute(BookingGateRepository, (c) => ({
      get: (tripId) => c.get(AccountBookingsApi).gate(tripId),
    })),
    portRoute(BookingItemRepository, (c) => ({
      listByTrip: (tripId) => c.get(AccountBookingsApi).list(tripId),
    })),
    // Un viaje subido conserva su id: sus datos antiguos sin migrar ya están en la cuenta.
    portRoute(LegacyBookingPayloadReader, () => ({ read: async () => null })),
    commandRoute(SetGateCheck, (c) => (i) => c.get(AccountBookingsApi).setCheck(i)),
    commandRoute(ReopenBookingGate, (c) => (i) => c.get(AccountBookingsApi).reopen(i)),
    commandRoute(ApproveBookingGate, (c) => (i) => c.get(AccountBookingsApi).approve(i)),
    commandRoute(UpdateChecklist, (c) => (i) => c.get(AccountBookingsApi).updateChecklist(i)),
    commandRoute(SyncRouteBookings, (c) => (i) => c.get(AccountBookingsApi).sync(i)),
    commandRoute(SaveBookingItem, (c) => (i) => c.get(AccountBookingsApi).save(i)),
    commandRoute(CreateBookingExpense, (c) => (i) => c.get(AccountBookingsApi).createExpense(i)),
    viewRoute(
      GetBookingReceipt,
      (c) => (tripId, fileId) => c.get(AccountFiles).read(tripId, fileId),
    ),
    commandRoute(CycleBookingStatus, (c) => (i) => c.get(AccountBookingsApi).cycleStatus(i)),
    commandRoute(DeleteBookingItem, (c) => (i) => c.get(AccountBookingsApi).delete(i)),
    commandRoute(
      InvalidateRouteApproval,
      (c) => (i) => c.get(AccountBookingsApi).gateChanged(i.tripId),
    ),
  ],
  // Copiar y borrar un viaje del dispositivo van en una transacción.
  unrouted: [CopyTripBookings, RemoveTripBookings],
};

export const withBookingsAccount = withAccount(BOOKINGS_ACCOUNT);

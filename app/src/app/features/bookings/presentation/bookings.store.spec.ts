import { TestBed } from '@angular/core/testing';
import { savedWithoutReceipt } from '@/shared/kernel/application/receipt-validation';
import type { TripId } from '@/shared/kernel/domain/ids';
import { err } from '@/shared/kernel/domain/result';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';
import {
  ApproveBookingGate,
  CycleBookingStatus,
  DeleteBookingItem,
  ReopenBookingGate,
  SaveBookingItem,
  SetGateCheck,
  SyncRouteBookings,
  UpdateChecklist,
} from '../application/booking.use-cases';
import { GetBookingsOverviewQuery } from '../application/bookings.queries';
import type { BookingItemInput } from '../domain/booking-item';
import { BookingsStore } from './bookings.store';

/** Si se perdiera el aviso, la persona creería que el recibo está guardado; si no se cerrara, lo repetiría. */
describe('BookingsStore: guardado sin recibo (TV2-027)', () => {
  it('cierra el formulario, recarga y deja el aviso a la vista', async () => {
    let reads = 0;
    const read = async () => {
      reads++;
      return { trip: { members: [] }, plan: null, state: { gate: { approved: false }, items: [] } };
    };
    const failing = async () => err(savedWithoutReceipt());
    TestBed.configureTestingModule({
      providers: [
        BookingsStore,
        { provide: GetBookingsOverviewQuery, useValue: { execute: read } },
        { provide: SaveBookingItem, useValue: { execute: failing } },
        { provide: TripPermissions, useValue: { canIn: () => true } },
        { provide: ApproveBookingGate, useValue: {} },
        { provide: CycleBookingStatus, useValue: {} },
        { provide: DeleteBookingItem, useValue: {} },
        { provide: ReopenBookingGate, useValue: {} },
        { provide: SetGateCheck, useValue: {} },
        { provide: SyncRouteBookings, useValue: {} },
        { provide: UpdateChecklist, useValue: {} },
      ],
    });
    const store = TestBed.inject(BookingsStore);
    await store.open('t1' as TripId);
    expect([store.state(), reads]).toEqual(['ready', 1]);

    expect(await store.save(null, {} as BookingItemInput)).toBeNull();
    expect(reads).toBe(2);
    expect(store.error()).toBe(savedWithoutReceipt().message);
    expect(store.announcement()).toBe('');
  });
});

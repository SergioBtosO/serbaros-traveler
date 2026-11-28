import type { TripId } from '@/shared/kernel/domain/ids';
import {
  NullCopyTripBookings,
  NullGetBookingSummariesQuery,
  NullHasMemberBookingsQuery,
  NullListScheduleBookingItemsQuery,
} from './null-bookings-contracts';

const t1 = 't1' as TripId;

describe('Adaptadores nulos de bookings (arranque de S05)', () => {
  it('responden como un viaje sin puerta ni partidas', async () => {
    expect(await new NullGetBookingSummariesQuery().execute([t1])).toEqual([
      { tripId: t1, approved: false, routeApproved: false, items: 0, pendingItems: 0 },
    ]);
    expect(await new NullListScheduleBookingItemsQuery().execute()).toEqual([]);
    expect(await new NullHasMemberBookingsQuery().execute()).toBe(false);
    expect((await new NullCopyTripBookings().execute()).size).toBe(0);
  });
});

import { Injector } from '@angular/core';
import { GetAgendaSummariesQuery } from '@/features/agenda/public-api';
import { GetBookingSummariesQuery, type BookingSummary } from '@/features/bookings/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { BookingsAgendaRouteWork } from './bookings-agenda-route-work';

const tripId = 't1' as TripId;

function work(booking: Partial<BookingSummary>, entries: number) {
  return Injector.create({
    providers: [
      {
        provide: GetBookingSummariesQuery,
        useValue: {
          execute: async () => [
            {
              tripId,
              approved: false,
              routeApproved: false,
              items: 0,
              pendingItems: 0,
              ...booking,
            },
          ],
        },
      },
      {
        provide: GetAgendaSummariesQuery,
        useValue: { execute: async () => [{ tripId, entries, experiences: 0 }] },
      },
      { provide: BookingsAgendaRouteWork, useClass: BookingsAgendaRouteWork },
    ],
  }).get(BookingsAgendaRouteWork);
}

describe('BookingsAgendaRouteWork (ACL de planning sobre bookings y agenda, D-43)', () => {
  it('sin puerta aprobada, partidas ni entradas no hay trabajo', async () => {
    expect(await work({}, 0).hasWork(tripId)).toBe(false);
  });

  it.each<[Partial<BookingSummary>, number]>([
    [{ approved: true }, 0],
    [{ items: 1 }, 0],
    [{}, 1],
  ])('hay trabajo con %o y %i entradas', async (booking, entries) => {
    expect(await work(booking, entries).hasWork(tripId)).toBe(true);
  });
});

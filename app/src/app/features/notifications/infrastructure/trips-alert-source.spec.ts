import { Injector } from '@angular/core';
import { GetBookingSummariesQuery } from '@/features/bookings/public-api';
import { ListTripSummariesQuery, type TripSummary } from '@/features/trips/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { TripsAlertSource } from './trips-alert-source';

const summary = (hasOrigins: boolean): TripSummary => ({
  id: '00000000-0000-4000-8000-000000010001' as TripId,
  title: 'Japón',
  startDate: '2026-12-09' as LocalDate,
  endDate: null,
  updatedAt: '2026-11-25T10:00:00.000Z' as Instant,
  baseCurrency: 'EUR',
  membersMin: 2,
  membersMax: 8,
  activeMembers: 3,
  effectivePeople: 1,
  hasOrigins,
  membersWithoutOrigin: 2,
  unconfirmedMembers: 2,
});

function source(trips: TripSummary[], pendingItems = 0) {
  return Injector.create({
    providers: [
      { provide: ListTripSummariesQuery, useValue: { execute: async () => trips } },
      {
        provide: GetBookingSummariesQuery,
        useValue: {
          execute: async (ids: readonly TripId[]) =>
            ids.map((tripId) => ({
              tripId,
              approved: true,
              routeApproved: true,
              items: 3,
              pendingItems,
            })),
        },
      },
      { provide: TripsAlertSource, useClass: TripsAlertSource },
    ],
  }).get(TripsAlertSource);
}

describe('TripsAlertSource (ACL de notifications sobre trips, TV1-019, m10)', () => {
  it('mapea TripSummary a TripAlertInput sin leer el agregado completo', async () => {
    const [alert] = await source([summary(true)]).list();
    expect(alert).toEqual({
      tripId: '00000000-0000-4000-8000-000000010001',
      title: 'Japón',
      startDate: '2026-12-09',
      pendingBookings: 0,
      hasOrigins: true,
      membersWithoutOrigin: 2,
      unconfirmedMembers: 2,
      history: [],
    });
  });

  it('toma las reservas pendientes de bookings (RN-66, S05)', async () => {
    const [alert] = await source([summary(true)], 2).list();
    expect(alert?.pendingBookings).toBe(2);
  });

  it('indica si el viaje no tiene orígenes', async () => {
    const [alert] = await source([summary(false)]).list();
    expect(alert?.hasOrigins).toBe(false);
  });
});

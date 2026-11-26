import { Injector } from '@angular/core';
import { ListTripsQuery, type Trip } from '@/features/trips/public-api';
import { TripsAlertSource } from './trips-alert-source';

const ORIGIN = '00000000-0000-4000-8000-000000050001';

const trip = (members: { status: string; livesIn: string | null }[], withOrigin: boolean): Trip =>
  ({
    id: '00000000-0000-4000-8000-000000010001',
    definition: { title: 'Japón', dates: { start: '2026-12-09', end: null } },
    members,
    origins: withOrigin ? [{ id: ORIGIN, name: 'Madrid' }] : [],
  }) as unknown as Trip;

function source(trips: Trip[]) {
  return Injector.create({
    providers: [
      { provide: ListTripsQuery, useValue: { execute: async () => trips } },
      { provide: TripsAlertSource, useClass: TripsAlertSource },
    ],
  }).get(TripsAlertSource);
}

describe('TripsAlertSource (ACL de notifications sobre trips, TV1-019)', () => {
  const members = [
    { status: 'confirmed', livesIn: ORIGIN },
    { status: 'pending', livesIn: null },
    { status: 'pending', livesIn: null },
    { status: 'inactive', livesIn: null }, // baja (D-16): no cuenta
  ];

  it('cuenta personas sin origen e integrantes sin confirmar, sin las bajas', async () => {
    const [alert] = await source([trip(members, true)]).list();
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

  it('indica si el viaje no tiene orígenes (la política entonces no avisa de «sin origen»)', async () => {
    const [alert] = await source([trip(members, false)]).list();
    expect(alert?.hasOrigins).toBe(false);
  });
});

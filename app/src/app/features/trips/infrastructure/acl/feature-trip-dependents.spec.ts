import { Injector } from '@angular/core';
import { CopyTripAgenda, RemoveTripAgenda } from '@/features/agenda/public-api';
import { CopyTripBookings, RemoveTripBookings } from '@/features/bookings/public-api';
import { CopyTripFinance } from '@/features/finance/public-api';
import { CopyTripPlan, RemoveTripPlan } from '@/features/planning/public-api';
import type { BookingItemId, MemberId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import { FeatureTripDependents } from './feature-trip-dependents';

const from = 't1' as TripId;
const to = 't2' as TripId;
const at = '2026-11-28T10:00:00.000Z' as Instant;

function setup() {
  const calls: string[] = [];
  const stops = new Map([['s1' as StopId, 's2' as StopId]]);
  const items = new Map([['b1' as BookingItemId, 'b2' as BookingItemId]]);
  const members = new Map([['m1' as MemberId, 'm2' as MemberId]]);
  const agendaCopies: unknown[] = [];
  const deps = Injector.create({
    providers: [
      {
        provide: CopyTripPlan,
        useValue: { execute: async () => (calls.push('copy plan'), stops) },
      },
      {
        provide: RemoveTripPlan,
        useValue: { execute: async () => void calls.push('remove plan') },
      },
      {
        provide: CopyTripBookings,
        useValue: {
          execute: async (_f: TripId, _t: TripId, s: unknown, m: unknown) => {
            calls.push(
              s === stops && m === members
                ? 'copy bookings con paradas e integrantes'
                : 'copy bookings',
            );
            return items;
          },
        },
      },
      {
        provide: RemoveTripBookings,
        useValue: { execute: async () => void calls.push('remove bookings') },
      },
      {
        provide: CopyTripAgenda,
        useValue: {
          execute: async (_f: TripId, _t: TripId, maps: unknown) => {
            agendaCopies.push(maps);
            calls.push('copy agenda');
          },
        },
      },
      {
        provide: RemoveTripAgenda,
        useValue: { execute: async () => void calls.push('remove agenda') },
      },
      {
        provide: CopyTripFinance,
        useValue: {
          execute: async (_f: TripId, _t: TripId, m: unknown) => {
            calls.push(m === members ? 'copy finance con integrantes' : 'copy finance');
          },
        },
      },
      { provide: FeatureTripDependents, useClass: FeatureTripDependents },
    ],
  }).get(FeatureTripDependents);
  return { deps, calls, stops, items, members, agendaCopies };
}

describe('FeatureTripDependents (cascadas por viaje, S05/S06)', () => {
  it('copia plan, reservas, agenda y finanzas en orden y pasa los mapas de ids', async () => {
    const { deps, calls, stops, items, members, agendaCopies } = setup();
    expect(await deps.copy(from, to, at, members)).toBe(stops);
    expect(calls).toEqual([
      'copy plan',
      'copy bookings con paradas e integrantes',
      'copy agenda',
      'copy finance con integrantes',
    ]);
    expect(agendaCopies).toEqual([{ stops, bookingItems: items }]);
  });

  it('borra agenda, reservas y plan, en orden inverso', async () => {
    const { deps, calls } = setup();
    await deps.remove(from);
    expect(calls).toEqual(['remove agenda', 'remove bookings', 'remove plan']);
  });
});

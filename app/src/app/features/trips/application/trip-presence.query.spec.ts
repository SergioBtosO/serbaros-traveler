import type { StopId } from '@/shared/kernel/domain/ids';
import { addMember, deactivateMember, type Trip } from '../domain/trip';
import { memberId, sampleTrip, tripId } from '../testing/trip-fixtures';
import { GetTripPresenceQuery } from './trip-presence.query';

const S0 = '00000000-0000-4000-8000-000000000201' as StopId;
const S1 = '00000000-0000-4000-8000-000000000202' as StopId;
const stops = [
  { id: S0, name: 'Ciudad A' },
  { id: S1, name: 'Ciudad B' },
];

function tripWithItinerary(): Trip {
  const base = sampleTrip(1);
  const second = addMember(base, {
    id: memberId(2),
    name: 'Segunda',
    status: 'pending',
    itinerary: {
      joinStopId: S1,
      leaveStopId: null,
      arrivalMode: null,
      departureMode: null,
      returnTo: '',
    },
  });
  if (!second.ok) throw new Error(second.error.code);
  const third = addMember(second.value, { id: memberId(3), name: 'Tercera' });
  if (!third.ok) throw new Error(third.error.code);
  const inactive = deactivateMember(third.value, memberId(3));
  if (!inactive.ok) throw new Error(inactive.error.code);
  return inactive.value;
}

describe('GetTripPresenceQuery (S05, D-18)', () => {
  it('integrantes sin PII, mínimo, fechas y presencia por parada sin bajas', async () => {
    const trip = tripWithItinerary();
    const query = new GetTripPresenceQuery({ execute: async () => trip });
    const presence = await query.execute(trip.id, stops);
    expect(presence?.membersMin).toBe(2);
    expect(presence?.startDate).toBe('2026-12-09');
    expect(presence?.members.map((m) => [m.id, m.status])).toEqual([
      [memberId(1), 'confirmed'],
      [memberId(2), 'pending'],
      [memberId(3), 'inactive'],
    ]);
    expect(Object.keys(presence!.members[0]!).sort()).toEqual(['color', 'id', 'name', 'status']);
    expect(presence?.presence.get(S0)).toEqual([memberId(1)]);
    expect(presence?.presence.get(S1)).toEqual([memberId(1), memberId(2)]);
  });

  it('viaje inexistente: null', async () => {
    const query = new GetTripPresenceQuery({ execute: async () => null });
    expect(await query.execute(tripId(9), stops)).toBeNull();
  });
});

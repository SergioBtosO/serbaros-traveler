import type { MemberId, OriginId } from '@/shared/kernel/domain/ids';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { LIVES_AT_DESTINATION } from '../domain/member';
import { InMemoryTripRepository } from '../testing/in-memory-trip-repository';
import { memberId, sampleTrip, tripId } from '../testing/trip-fixtures';
import { AddMember } from './member.use-cases';
import { AddOrigin, RemoveOrigin, SetResidents, UpdateOrigin } from './origin.use-cases';
import { TripEditor } from './trip-editor';

function setup() {
  const trips = new InMemoryTripRepository([sampleTrip(1)]);
  const editor = new TripEditor(trips, new FixedClock());
  const ids = new SequentialIdGenerator();
  return {
    id: tripId(1),
    add: new AddOrigin(editor, ids),
    update: new UpdateOrigin(editor),
    remove: new RemoveOrigin(editor),
    residents: new SetResidents(editor),
    addMember: new AddMember(editor, ids),
    saved: async () => (await trips.get(tripId(1)))!,
  };
}

describe('Orígenes (TV1-029)', () => {
  it('añade orígenes con nombre único sin tildes ni mayúsculas (RN-15)', async () => {
    const { add, id, saved } = setup();
    const bogota = await add.execute({
      tripId: id,
      name: 'Bogotá',
      countryName: 'Colombia',
      point: { lat: 4.71, lon: -74.07 },
    });
    expect(bogota.ok).toBe(true);
    const again = await add.execute({ tripId: id, name: 'bogota', countryName: '', point: null });
    expect(!again.ok && again.error.code).toBe('ORIGIN_DUPLICATED');
    expect((await saved()).origins.map((o) => o.name)).toEqual(['Bogotá']);
  });

  it('guarda dónde se unen y en qué llegan, y quién vive allí', async () => {
    const { add, update, residents, addMember, id, saved } = setup();
    const added = await add.execute({ tripId: id, name: 'Lima', countryName: 'Perú', point: null });
    const originId = (added.ok ? added.value.originId : '') as OriginId;
    const ana = await addMember.execute({ tripId: id, member: { name: 'Ana' } });
    const anaId = (ana.ok ? ana.value.memberId : '') as MemberId;

    await update.execute({
      tripId: id,
      originId,
      preferences: { joinStopId: null, leaveStopId: null, arrivalMode: 'bus', departureMode: null },
    });
    await residents.execute({ tripId: id, residence: originId, memberIds: [anaId, memberId(1)] });
    let trip = await saved();
    expect(trip.origins[0].preferences.arrivalMode).toBe('bus');
    expect(trip.members.every((m) => m.livesIn === originId)).toBe(true);

    // Quien sale de la lista queda sin origen; quien pasa al destino deja su origen anterior.
    await residents.execute({ tripId: id, residence: LIVES_AT_DESTINATION, memberIds: [anaId] });
    trip = await saved();
    expect(trip.members.find((m) => m.id === anaId)?.livesIn).toBe(LIVES_AT_DESTINATION);
    expect(trip.members.find((m) => m.id === memberId(1))?.livesIn).toBe(originId);
  });

  it('al quitar un origen, sus integrantes quedan sin origen (RN-16)', async () => {
    const { add, remove, residents, id, saved } = setup();
    const added = await add.execute({ tripId: id, name: 'Quito', countryName: '', point: null });
    const originId = (added.ok ? added.value.originId : '') as OriginId;
    await residents.execute({ tripId: id, residence: originId, memberIds: [memberId(1)] });
    await remove.execute({ tripId: id, originId });
    const trip = await saved();
    expect(trip.origins).toEqual([]);
    expect(trip.members[0].livesIn).toBeNull();
  });

  it('no asigna residentes a un origen que no existe', async () => {
    const { residents, id } = setup();
    const result = await residents.execute({
      tripId: id,
      residence: '00000000-0000-4000-8000-000000000000' as OriginId,
      memberIds: [memberId(1)],
    });
    expect(!result.ok && result.error.code).toBe('MEMBER_ORIGIN_NOT_FOUND');
  });
});

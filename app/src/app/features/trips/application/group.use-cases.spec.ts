import type { GroupId, MemberId } from '@/shared/kernel/domain/ids';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { InMemoryTripRepository } from '../testing/in-memory-trip-repository';
import { memberId, sampleTrip, tripId } from '../testing/trip-fixtures';
import { RemoveGroup, SaveGroup } from './group.use-cases';
import { AddMember } from './member.use-cases';
import { TripEditor } from './trip-editor';

async function setup() {
  const trips = new InMemoryTripRepository([sampleTrip(1)]);
  const editor = new TripEditor(trips, new FixedClock());
  const ids = new SequentialIdGenerator();
  const added = await new AddMember(editor, ids).execute({
    tripId: tripId(1),
    member: { name: 'Ana' },
  });
  return {
    id: tripId(1),
    ana: (added.ok ? added.value.memberId : '') as MemberId,
    save: new SaveGroup(editor, ids),
    remove: new RemoveGroup(editor),
    saved: async () => (await trips.get(tripId(1)))!,
  };
}

describe('Grupos personalizados (TV1-029, P12, RN-19)', () => {
  it('crea un grupo con tipos y lo edita', async () => {
    const { save, id, ana, saved } = await setup();
    const created = await save.execute({
      tripId: id,
      groupId: null,
      name: 'Pareja',
      types: ['couple'],
      memberIds: [memberId(1), ana],
    });
    expect(created.ok && created.value.merged).toBe(false);
    const group = (await saved()).groups[0];
    expect(group).toMatchObject({ name: 'Pareja', types: ['couple'] });

    await save.execute({
      tripId: id,
      groupId: group.id,
      name: 'Habitación 1',
      types: ['room'],
      memberIds: [ana],
    });
    expect((await saved()).groups).toMatchObject([{ name: 'Habitación 1', memberIds: [ana] }]);
  });

  it('con las mismas personas que otro grupo, le suma los tipos en lugar de duplicarlo', async () => {
    const { save, id, ana, saved } = await setup();
    const people = [memberId(1), ana];
    await save.execute({
      tripId: id,
      groupId: null,
      name: 'Pareja',
      types: ['couple'],
      memberIds: people,
    });
    const twin = await save.execute({
      tripId: id,
      groupId: null,
      name: 'Habitación',
      types: ['room'],
      memberIds: [ana, memberId(1)],
    });
    expect(twin.ok && twin.value.merged).toBe(true);
    expect((await saved()).groups).toMatchObject([{ name: 'Pareja', types: ['couple', 'room'] }]);
  });

  it('sin nombre o sin personas no se guarda; eliminar deja a las personas en el viaje', async () => {
    const { save, remove, id, ana, saved } = await setup();
    const empty = await save.execute({
      tripId: id,
      groupId: null,
      name: '',
      types: [],
      memberIds: [ana],
    });
    expect(!empty.ok && empty.error.code).toBe('GROUP_INCOMPLETE');

    await save.execute({ tripId: id, groupId: null, name: 'Amigos', types: [], memberIds: [ana] });
    const group = (await saved()).groups[0];
    expect(group.types).toEqual(['group']);
    await remove.execute({ tripId: id, groupId: group.id as GroupId });
    const trip = await saved();
    expect(trip.groups).toEqual([]);
    expect(trip.members).toHaveLength(2);
  });
});

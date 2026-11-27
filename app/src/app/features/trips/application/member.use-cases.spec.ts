import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { DEFAULT_MEMBER_FIELDS_CONFIG } from '../domain/member';
import { InMemoryTripRepository } from '../testing/in-memory-trip-repository';
import { memberId, sampleTrip, tripId } from '../testing/trip-fixtures';
import { MemberReferences } from './member-references';
import {
  AddMember,
  ConfigureMemberFields,
  DeactivateMember,
  RemoveMember,
  SetMemberStatus,
  UpdateMember,
} from './member.use-cases';
import { TripEditor } from './trip-editor';

class StubReferences extends MemberReferences {
  readonly referenced = new Set<string>();
  async hasReferences(_tripId: TripId, id: MemberId): Promise<boolean> {
    return this.referenced.has(id);
  }
}

function setup() {
  const trips = new InMemoryTripRepository([sampleTrip(1)]);
  const editor = new TripEditor(trips, new FixedClock());
  const references = new StubReferences();
  return {
    trips,
    references,
    id: tripId(1),
    add: new AddMember(editor, new SequentialIdGenerator()),
    update: new UpdateMember(editor),
    status: new SetMemberStatus(editor),
    deactivate: new DeactivateMember(editor),
    remove: new RemoveMember(editor, references),
    fields: new ConfigureMemberFields(editor),
    saved: async () => (await trips.get(tripId(1)))!,
  };
}

describe('Integrantes (TV1-029, P11)', () => {
  it('añade con color de la paleta, rol Viajero y estado confirmado, y guarda (RN-13, RN-14)', async () => {
    const { add, id, saved } = setup();
    const result = await add.execute({ tripId: id, member: { name: '  Ana  ' } });
    expect(result.ok).toBe(true);
    const trip = await saved();
    const ana = trip.members.find((m) => m.name === 'Ana')!;
    expect(ana).toMatchObject({ role: 'traveler', status: 'confirmed', color: '#fbbf24' });
    expect(result.ok && result.value.memberId).toBe(ana.id);
    expect(trip.meta.version).toBe(2);
  });

  it('exige el nombre y los campos marcados como obligatorios (RN-11), no retroactivamente', async () => {
    const { add, fields, id, saved } = setup();
    const noName = await add.execute({ tripId: id, member: { name: '  ' } });
    expect(!noName.ok && noName.error.code).toBe('MEMBER_NAME_REQUIRED');

    await fields.execute({
      tripId: id,
      config: { ...DEFAULT_MEMBER_FIELDS_CONFIG, email: 'required' },
    });
    const noEmail = await add.execute({ tripId: id, member: { name: 'Bea' } });
    expect(!noEmail.ok && noEmail.error.code).toBe('MEMBER_FIELD_REQUIRED');
    const withEmail = await add.execute({
      tripId: id,
      member: { name: 'Bea', personalData: { email: 'bea@example.com' } },
    });
    expect(withEmail.ok).toBe(true);
    // El integrante anterior, sin correo, sigue ahí.
    expect((await saved()).members).toHaveLength(2);
  });

  it('al superar el máximo de integrantes, el máximo sube solo (RN-03)', async () => {
    const { add, id, saved } = setup();
    for (let i = 0; i < 8; i++) await add.execute({ tripId: id, member: { name: `P${i}` } });
    const trip = await saved();
    expect(trip.members).toHaveLength(9);
    expect(trip.definition.membersMax).toBe(9);
  });

  it('edita nombre, rol y datos personales', async () => {
    const { update, id, saved } = setup();
    await update.execute({
      tripId: id,
      memberId: memberId(1),
      member: { name: 'Organizadora', role: 'partner', personalData: { city: 'Madrid' } },
    });
    expect((await saved()).members[0]).toMatchObject({
      name: 'Organizadora',
      role: 'partner',
      personalData: { city: 'Madrid' },
    });
  });

  it('cambia entre confirmado y pendiente, da de baja y reactiva (D-16, D-32)', async () => {
    const { status, deactivate, id, saved } = setup();
    await status.execute({ tripId: id, memberId: memberId(1), status: 'pending' });
    expect((await saved()).members[0].status).toBe('pending');
    await deactivate.execute({ tripId: id, memberId: memberId(1) });
    expect((await saved()).members[0].status).toBe('inactive');
    await status.execute({ tripId: id, memberId: memberId(1), status: 'confirmed' });
    expect((await saved()).members[0].status).toBe('confirmed');
  });

  it('solo borra a quien no tiene referencias; si las tiene, MEMBER_HAS_REFERENCES', async () => {
    const { add, remove, references, id, saved } = setup();
    const added = await add.execute({ tripId: id, member: { name: 'Carla' } });
    const carla = added.ok ? added.value.memberId : ('' as MemberId);

    references.referenced.add(carla);
    const blocked = await remove.execute({ tripId: id, memberId: carla });
    expect(!blocked.ok && blocked.error.code).toBe('MEMBER_HAS_REFERENCES');

    references.referenced.clear();
    expect((await remove.execute({ tripId: id, memberId: carla })).ok).toBe(true);
    expect((await saved()).members.map((m) => m.id)).toEqual([memberId(1)]);
  });

  it('un viaje que no existe da TRIP_NOT_FOUND', async () => {
    const { add } = setup();
    const result = await add.execute({ tripId: tripId(9), member: { name: 'X' } });
    expect(!result.ok && result.error.code).toBe('TRIP_NOT_FOUND');
  });
});

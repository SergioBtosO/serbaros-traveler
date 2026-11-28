import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { RecordingActivityLog } from '@/shared/kernel/testing/recording-activity-log';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { InMemoryTripRepository } from '../testing/in-memory-trip-repository';
import { DEFINITION, sampleTrip, tripId } from '../testing/trip-fixtures';
import { SaveGroup } from './group.use-cases';
import { MemberReferences } from './member-references';
import { AddMember, RemoveMember, SetMemberStatus, UpdateMember } from './member.use-cases';
import { ClearTripActivity, GetTripActivityQuery } from './trip-activity.use-cases';
import { TripEditor } from './trip-editor';
import { UpdateTripDefinition } from './update-trip-definition.use-case';

class NoReferences extends MemberReferences {
  async hasReferences(): Promise<boolean> {
    return false;
  }
}

function setup() {
  const trips = new InMemoryTripRepository([sampleTrip(1)]);
  const log = new RecordingActivityLog();
  const editor = new TripEditor(trips, new FixedClock(), log);
  const id = tripId(1) as TripId;
  const ids = new SequentialIdGenerator();
  return {
    trips,
    log,
    id,
    add: new AddMember(editor, ids),
    update: new UpdateMember(editor),
    status: new SetMemberStatus(editor),
    remove: new RemoveMember(editor, new NoReferences()),
    definition: new UpdateTripDefinition(trips, new FixedClock(), log),
    saveGroup: new SaveGroup(editor, ids),
    query: new GetTripActivityQuery(trips, log),
    clear: new ClearTripActivity(log),
  };
}

describe('Bitácora de trips (RN-10, ADR-007)', () => {
  it('anota cada cambio guardado sin nombres; la consulta pone el nombre actual', async () => {
    const { add, update, status, remove, log, id, query } = setup();
    const added = await add.execute({ tripId: id, member: { name: 'Ana' } });
    if (!added.ok) throw new Error(added.error.message);
    const memberId = added.value.memberId;
    await status.execute({ tripId: id, memberId, status: 'pending' });
    await update.execute({ tripId: id, memberId, member: { name: 'Ana María' } });

    // Lo guardado cita por id, no por nombre.
    expect(log.texts(id).some((t) => t.includes('Ana'))).toBe(false);
    expect((await query.execute(id)).map((e) => e.text)).toEqual([
      'Integrante actualizado: Ana María',
      'Ana María marcado como Pendiente',
      'Nuevo integrante añadido: Ana María',
    ]);

    // Tras borrarlo, sus entradas lo citan como «un integrante».
    await remove.execute({ tripId: id, memberId });
    const after = (await query.execute(id)).map((e) => e.text);
    expect(after[0]).toBe('Integrante eliminado');
    expect(after.at(-1)).toBe('Nuevo integrante añadido: un integrante');
  });

  it('m1: un grupo que se fusiona con su gemelo se anota como «Grupo actualizado» con sus integrantes', async () => {
    const { add, saveGroup, log, id } = setup();
    const people: MemberId[] = [];
    for (const name of ['Ana', 'Beto']) {
      const added = await add.execute({ tripId: id, member: { name } });
      if (!added.ok) throw new Error(added.error.message);
      people.push(added.value.memberId);
    }
    const base = { tripId: id, groupId: null, memberIds: people };
    await saveGroup.execute({ ...base, name: 'Pareja', types: ['couple'] });
    const twin = await saveGroup.execute({ ...base, name: 'Habitación', types: ['room'] });
    expect(twin.ok && twin.value.merged).toBe(true);
    expect(log.texts(id).slice(-2)).toEqual([
      'Grupo creado (2 integrantes)',
      'Grupo actualizado (2 integrantes)',
    ]);

    // Editar otro grupo hasta dejarlo con las mismas personas también fusiona.
    const solo = await saveGroup.execute({
      ...base,
      memberIds: [people[0]!],
      name: 'Solo',
      types: [],
    });
    if (!solo.ok) throw new Error(solo.error.message);
    const soloId = solo.value.trip.groups.find((g) => g.name === 'Solo')!.id;
    const edited = await saveGroup.execute({ ...base, groupId: soloId, name: 'Solo', types: [] });
    expect(edited.ok && edited.value.merged).toBe(true);
    expect(log.texts(id).slice(-2)).toEqual([
      'Grupo creado (1 integrantes)',
      'Grupo actualizado (2 integrantes)',
    ]);
  });

  it('un comando que falla no anota nada, y la bitácora caída no impide guardar', async () => {
    const { status, log, id, trips } = setup();
    const missing = await status.execute({
      tripId: id,
      memberId: '00000000-0000-4000-8000-00000000ffff' as MemberId,
      status: 'pending',
    });
    expect(missing.ok).toBe(false);
    expect(log.entries).toEqual([]);

    log.failing = true;
    const add = new AddMember(
      new TripEditor(trips, new FixedClock(), log),
      new SequentialIdGenerator(),
    );
    const added = await add.execute({ tripId: id, member: { name: 'Beto' } });
    expect(added.ok).toBe(true);
  });

  it('la definición del viaje se anota con su título; «Borrar historial» vacía la del viaje', async () => {
    const { definition, query, clear, id } = setup();
    await definition.execute({
      tripId: id,
      expectedVersion: 1,
      definition: { ...DEFINITION, title: 'Japón y Corea' },
    });
    expect((await query.execute(id)).map((e) => [e.category, e.text])).toEqual([
      ['trip', 'Se actualizó la definición del viaje "Japón y Corea"'],
    ]);
    await clear.execute(id);
    expect(await query.execute(id)).toEqual([]);
  });
});

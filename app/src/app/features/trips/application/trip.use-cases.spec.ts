import type { TripId } from '@/shared/kernel/domain/ids';
import type { LocalDate } from '@/shared/kernel/domain/time';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { ImmediateTransactionRunner } from '@/shared/kernel/testing/immediate-transaction-runner';
import { RecordingTripScopedDataEraser } from '@/shared/kernel/testing/recording-trip-scoped-data-eraser';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { addMember, addOrigin, deactivateMember } from '../domain/trip';
import { InMemoryTripRepository } from '../testing/in-memory-trip-repository';
import {
  FixedCurrentTravelerReader,
  RecordingTripDependents,
  SAMPLE_TRAVELER,
} from '../testing/trip-doubles';
import { DEFINITION, nextVersion, sampleTrip, tripId } from '../testing/trip-fixtures';
import { CreateTrip } from './create-trip.use-case';
import { DeleteTrip } from './delete-trip.use-case';
import { GetTripQuery } from './get-trip.query';
import { ListTripSummariesQuery } from './list-trip-summaries.query';
import { ListTripsQuery } from './list-trips.query';
import { RenameLinkedMembers } from './rename-linked-members.use-case';
import { UpdateTripDefinition } from './update-trip-definition.use-case';

const errorCode = (result: { ok: boolean; error?: { code: string } }) =>
  result.ok ? null : result.error?.code;

describe('CreateTrip', () => {
  function setup(traveler = new FixedCurrentTravelerReader()) {
    const trips = new InMemoryTripRepository();
    const clock = new FixedClock('2026-11-25T10:00:00.000Z');
    return { trips, create: new CreateTrip(trips, traveler, new SequentialIdGenerator(), clock) };
  }

  it('crea el viaje con versión 1 y lo guarda', async () => {
    const { trips, create } = setup();
    const result = await create.execute(DEFINITION);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.definition.title).toBe('Japón');
    expect(result.value.meta).toEqual({
      createdAt: '2026-11-25T10:00:00.000Z',
      updatedAt: '2026-11-25T10:00:00.000Z',
      version: 1,
    });
    expect(await trips.get(result.value.id)).toEqual(result.value);
  });

  it('el Viajero entra como organizador confirmado y enlazado a su perfil (getViajeroAsTraveler)', async () => {
    const { create } = setup();
    const result = await create.execute(DEFINITION);
    if (!result.ok) throw new Error(result.error.code);
    expect(result.value.members).toHaveLength(1);
    expect(result.value.members[0]).toMatchObject({
      name: SAMPLE_TRAVELER.name,
      role: 'organizer',
      status: 'confirmed',
      travelerProfileId: SAMPLE_TRAVELER.id,
    });
  });

  it('sin Viajero el viaje empieza sin integrantes', async () => {
    const { create } = setup(new FixedCurrentTravelerReader(null));
    const result = await create.execute(DEFINITION);
    expect(result.ok && result.value.members).toEqual([]);
  });

  it('devuelve el error del dominio y no guarda nada si la definición no es válida', async () => {
    const { trips, create } = setup();
    expect(errorCode(await create.execute({ ...DEFINITION, title: '  ' }))).toBe(
      'TRIP_TITLE_REQUIRED',
    );
    expect(
      errorCode(await create.execute({ ...DEFINITION, endDate: '2026-12-01' as LocalDate })),
    ).toBe('TRIP_END_BEFORE_START');
    expect(await trips.list()).toEqual([]);
  });

  it('si no se puede guardar devuelve TRIP_NOT_PERSISTED', async () => {
    const { trips, create } = setup();
    trips.failWrites = true;
    expect(errorCode(await create.execute(DEFINITION))).toBe('TRIP_NOT_PERSISTED');
  });
});

describe('UpdateTripDefinition', () => {
  function setup() {
    const original = sampleTrip(1);
    const trips = new InMemoryTripRepository([original]);
    const clock = new FixedClock('2026-11-26T09:00:00.000Z');
    return { original, trips, update: new UpdateTripDefinition(trips, clock) };
  }

  it('cambia la definición, conserva el resto y sube la versión', async () => {
    const { original, trips, update } = setup();
    const result = await update.execute({
      tripId: original.id,
      expectedVersion: 1,
      definition: { ...DEFINITION, title: 'Japón y Corea' },
    });
    if (!result.ok) throw new Error(result.error.code);
    expect(result.value.trip.definition.title).toBe('Japón y Corea');
    expect(result.value.trip.members).toEqual(original.members);
    expect(result.value.trip.meta).toEqual({
      createdAt: original.meta.createdAt,
      updatedAt: '2026-11-26T09:00:00.000Z',
      version: 2,
    });
    expect(result.value.baseCurrencyChanged).toBe(false);
    expect(await trips.get(original.id)).toEqual(result.value.trip);
  });

  it('D-25: permite cambiar la moneda base e indica que hay que avisar', async () => {
    const { original, update } = setup();
    const result = await update.execute({
      tripId: original.id,
      expectedVersion: 1,
      definition: { ...DEFINITION, baseCurrency: 'USD' },
    });
    expect(result.ok && result.value.baseCurrencyChanged).toBe(true);
    expect(result.ok && result.value.goalConversion).toBeNull();
  });

  it('D-33: convierte la meta en la moneda base anterior, la guarda y devuelve la conversión', async () => {
    const { original, update, trips } = setup();
    const goal = {
      scope: 'group' as const,
      amount: { amountMinor: 300000, currency: 'EUR' as const },
    };
    const withGoal = await update.execute({
      tripId: original.id,
      expectedVersion: 1,
      definition: { ...DEFINITION, budgetGoal: goal },
    });
    expect(withGoal.ok).toBe(true);
    const result = await update.execute({
      tripId: original.id,
      expectedVersion: 2,
      definition: { ...DEFINITION, baseCurrency: 'USD', budgetGoal: goal },
    });
    const usd = { amountMinor: 324000, currency: 'USD' };
    expect(result.ok && result.value.goalConversion).toEqual({
      from: goal.amount,
      to: usd,
      ratesVersion: 'legacy-2026-11',
    });
    expect((await trips.get(original.id))?.definition.budgetGoal).toEqual({
      scope: 'group',
      amount: usd,
    });
  });

  it('O2: si el viaje cambió en otra pestaña, no lo pisa', async () => {
    const { original, trips, update } = setup();
    await trips.save(nextVersion(original, '2026-11-26T08:00:00.000Z', 'Otra pestaña'));
    const result = await update.execute({
      tripId: original.id,
      expectedVersion: 1,
      definition: { ...DEFINITION, title: 'Esta pestaña' },
    });
    expect(errorCode(result)).toBe('TRIP_CHANGED_ELSEWHERE');
    expect((await trips.get(original.id))?.definition.title).toBe('Otra pestaña');
  });

  it('viaje inexistente, definición inválida y almacenamiento no disponible', async () => {
    const { original, trips, update } = setup();
    const input = { tripId: tripId(9), expectedVersion: 1, definition: DEFINITION };
    expect(errorCode(await update.execute(input))).toBe('TRIP_NOT_FOUND');
    expect(
      errorCode(
        await update.execute({
          ...input,
          tripId: original.id,
          definition: { ...DEFINITION, membersMin: 5, membersMax: 3 },
        }),
      ),
    ).toBe('TRIP_MEMBERS_MAX_BELOW_MIN');
    trips.failReads = true;
    expect(errorCode(await update.execute({ ...input, tripId: original.id }))).toBe(
      'TRIPS_UNAVAILABLE',
    );
  });
});

describe('DeleteTrip', () => {
  function setup() {
    const trips = new InMemoryTripRepository([sampleTrip(1), sampleTrip(2)]);
    const dependents = new RecordingTripDependents();
    const tx = new ImmediateTransactionRunner();
    const eraser = new RecordingTripScopedDataEraser();
    return { trips, dependents, tx, eraser, remove: new DeleteTrip(trips, dependents, tx, eraser) };
  }

  it('borra el viaje y lo que cuelga de él dentro de una transacción', async () => {
    const { trips, dependents, tx, eraser, remove } = setup();
    expect((await remove.execute(tripId(1))).ok).toBe(true);
    expect(eraser.erased).toEqual([tripId(1)]); // datos legacy sin modelar: sin PII huérfana
    expect(await trips.get(tripId(1))).toBeNull();
    expect(await trips.get(tripId(2))).not.toBeNull();
    expect(dependents.removed).toEqual([tripId(1)]);
    expect(tx.runs).toBe(1);
  });

  it('un viaje inexistente devuelve TRIP_NOT_FOUND sin tocar nada', async () => {
    const { dependents, remove } = setup();
    expect(errorCode(await remove.execute(tripId(9) as TripId))).toBe('TRIP_NOT_FOUND');
    expect(dependents.removed).toEqual([]);
  });

  it('si falla una parte devuelve TRIP_NOT_PERSISTED', async () => {
    const { dependents, remove } = setup();
    dependents.failOn = 'remove';
    expect(errorCode(await remove.execute(tripId(1)))).toBe('TRIP_NOT_PERSISTED');
  });
});

describe('ListTripsQuery y GetTripQuery', () => {
  it('listan del más reciente al más antiguo y leen uno por id', async () => {
    const old = sampleTrip(1, '2026-11-20T10:00:00.000Z');
    const recent = sampleTrip(2, '2026-11-24T10:00:00.000Z');
    const trips = new InMemoryTripRepository([old, recent]);
    expect((await new ListTripsQuery(trips).execute()).map((t) => t.id)).toEqual([
      recent.id,
      old.id,
    ]);
    expect(await new GetTripQuery(trips).execute(old.id)).toEqual(old);
    expect(await new GetTripQuery(trips).execute(tripId(9))).toBeNull();
  });
});

describe('ListTripSummariesQuery (m10)', () => {
  it('proyecta métricas y alertas sin PII ni bajas (D-16) en orden de actualización', async () => {
    const unwrap = <T>(r: { ok: true; value: T } | { ok: false; error: { code: string } }): T => {
      if (!r.ok) throw new Error(r.error.code);
      return r.value;
    };
    const originId = '00000000-0000-4000-8000-000000050001' as Parameters<
      typeof addOrigin
    >[1]['id'];
    let t1 = unwrap(
      addOrigin(sampleTrip(1, '2026-11-24T10:00:00.000Z'), { id: originId, name: 'Madrid' }),
    );
    t1 = unwrap(
      addMember(t1, {
        id: '00000000-0000-4000-8000-000000000202' as Parameters<typeof addMember>[1]['id'],
        name: 'Pendiente 1',
        status: 'pending',
        personalData: { email: 'secreto@example.com' },
      }),
    );
    t1 = unwrap(
      addMember(t1, {
        id: '00000000-0000-4000-8000-000000000203' as Parameters<typeof addMember>[1]['id'],
        name: 'Baja',
        status: 'pending',
      }),
    );
    t1 = unwrap(
      deactivateMember(
        t1,
        '00000000-0000-4000-8000-000000000203' as Parameters<typeof deactivateMember>[1],
      ),
    );
    const t2 = sampleTrip(2, '2026-11-26T10:00:00.000Z');

    const summaries = await new ListTripSummariesQuery(
      new InMemoryTripRepository([t1, t2]),
    ).execute();
    expect(summaries.map((s) => s.id)).toEqual([t2.id, t1.id]);
    expect(summaries[1]).toEqual({
      id: t1.id,
      title: 'Japón',
      startDate: '2026-12-09',
      endDate: '2026-12-16',
      updatedAt: '2026-11-24T10:00:00.000Z',
      baseCurrency: 'EUR',
      membersMin: 2,
      membersMax: 8,
      activeMembers: 2,
      effectivePeople: 1,
      hasOrigins: true,
      membersWithoutOrigin: 2,
      unconfirmedMembers: 1,
      travelerAvatars: [
        { name: 'Integrante de prueba', initials: 'IP', color: '#22d3ee' },
        { name: 'Pendiente 1', initials: 'P1', color: '#fbbf24' },
      ],
    });
    expect(summaries[1]).not.toHaveProperty('members');
    expect(summaries[1]).not.toHaveProperty('origins');
  });
});

describe('RenameLinkedMembers (RN-65)', () => {
  it('actualiza los integrantes enlazados, sube versión y omite viajes sin enlace', async () => {
    const base = sampleTrip(1);
    const linked = {
      ...base,
      members: [{ ...base.members[0], travelerProfileId: SAMPLE_TRAVELER.id }],
    };
    const other = sampleTrip(2);
    const unlinked = { ...other, members: [] };
    const trips = new InMemoryTripRepository([linked, unlinked]);
    const clock = new FixedClock('2026-11-27T10:00:00.000Z');

    await new RenameLinkedMembers(trips, clock).execute(SAMPLE_TRAVELER.id, '  Viajera Nueva ');

    const saved = await trips.get(linked.id);
    expect(saved?.members[0].name).toBe('Viajera Nueva');
    expect(saved?.meta).toMatchObject({ version: 2, updatedAt: '2026-11-27T10:00:00.000Z' });
    expect(await trips.get(unlinked.id)).toEqual(unlinked);
  });
});

import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { ImmediateTransactionRunner } from '@/shared/kernel/testing/immediate-transaction-runner';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { InMemoryTripRepository } from '../testing/in-memory-trip-repository';
import { RecordingTripDependents } from '../testing/trip-doubles';
import { sampleTrip, tripId } from '../testing/trip-fixtures';
import { DuplicateTrip } from './duplicate-trip.use-case';

const errorCode = (result: { ok: boolean; error?: { code: string } }) =>
  result.ok ? null : result.error?.code;

describe('DuplicateTrip', () => {
  function setup() {
    const original = sampleTrip(1);
    const trips = new InMemoryTripRepository([original]);
    const dependents = new RecordingTripDependents();
    const tx = new ImmediateTransactionRunner();
    const clock = new FixedClock('2026-11-26T09:00:00.000Z');
    const duplicate = new DuplicateTrip(trips, dependents, tx, new SequentialIdGenerator(), clock);
    return { original, trips, dependents, tx, duplicate };
  }

  it('copia el viaje con título «(Copia)», id e integrantes nuevos y versión 1', async () => {
    const { original, trips, dependents, tx, duplicate } = setup();
    const result = await duplicate.execute(original.id);
    if (!result.ok) throw new Error(result.error.code);
    const copy = result.value;
    expect(copy.id).not.toBe(original.id);
    expect(copy.definition.title).toBe('Japón (Copia)');
    expect(copy.meta).toEqual({
      createdAt: '2026-11-26T09:00:00.000Z',
      updatedAt: '2026-11-26T09:00:00.000Z',
      version: 1,
    });
    expect(copy.members).toHaveLength(original.members.length);
    expect(copy.members[0]?.id).not.toBe(original.members[0]?.id);
    expect(copy.members[0]?.name).toBe(original.members[0]?.name);
    expect(await trips.get(copy.id)).toEqual(copy);
    expect(await trips.get(original.id)).toEqual(original);
    expect(dependents.copies).toEqual([
      { from: original.id, to: copy.id, at: '2026-11-26T09:00:00.000Z' },
    ]);
    expect(tx.runs).toBe(1);
  });

  it('un viaje inexistente devuelve TRIP_NOT_FOUND', async () => {
    const { duplicate, dependents } = setup();
    expect(errorCode(await duplicate.execute(tripId(9)))).toBe('TRIP_NOT_FOUND');
    expect(dependents.copies).toEqual([]);
  });

  it('si falla la copia del plan o el guardado, devuelve TRIP_NOT_PERSISTED', async () => {
    const { original, trips, dependents, duplicate } = setup();
    dependents.failOn = 'copy';
    expect(errorCode(await duplicate.execute(original.id))).toBe('TRIP_NOT_PERSISTED');
    dependents.failOn = null;
    trips.failWrites = true;
    expect(errorCode(await duplicate.execute(original.id))).toBe('TRIP_NOT_PERSISTED');
  });
});

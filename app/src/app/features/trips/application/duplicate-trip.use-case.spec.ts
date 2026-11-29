import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import type { FileId } from '@/shared/kernel/domain/ids';
import { ImmediateTransactionRunner } from '@/shared/kernel/testing/immediate-transaction-runner';
import { InMemoryFileStorage } from '@/shared/kernel/testing/in-memory-file-storage';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { InMemoryTripRepository } from '../testing/in-memory-trip-repository';
import { RecordingTripDependents } from '../testing/trip-doubles';
import { sampleTrip, tripId } from '../testing/trip-fixtures';
import { DuplicateTrip } from './duplicate-trip.use-case';

const errorCode = (result: { ok: boolean; error?: { code: string } }) =>
  result.ok ? null : result.error?.code;

describe('DuplicateTrip', () => {
  const coverId = '00000000-0000-4000-8000-0000000000c0' as FileId;

  function setup(withCover = false) {
    const base = sampleTrip(1);
    const cover = { fileId: coverId, mimeType: 'image/jpeg' as const, sizeBytes: 5 };
    const original = withCover ? { ...base, definition: { ...base.definition, cover } } : base;
    const trips = new InMemoryTripRepository([original]);
    const dependents = new RecordingTripDependents();
    const tx = new ImmediateTransactionRunner();
    const clock = new FixedClock('2026-11-26T09:00:00.000Z');
    const files = new InMemoryFileStorage();
    if (withCover) {
      files.files.set(coverId, {
        fileId: coverId,
        tripId: original.id,
        mimeType: 'image/jpeg',
        blob: new Blob(['jpeg!'], { type: 'image/jpeg' }),
      });
    }
    const ids = new SequentialIdGenerator();
    const duplicate = new DuplicateTrip(trips, dependents, tx, ids, clock, files);
    return { original, trips, dependents, tx, duplicate, files };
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

  it('copia la portada como binario nuevo de la copia: borrar el original no se la quita (QA TV1-034)', async () => {
    const { original, duplicate, files } = setup(true);
    const result = await duplicate.execute(original.id);
    if (!result.ok) throw new Error(result.error.code);
    const cover = result.value.definition.cover!;
    expect(cover.fileId).not.toBe(coverId);
    expect(cover).toMatchObject({ mimeType: 'image/jpeg', sizeBytes: 5 });
    expect(files.files.get(cover.fileId)?.tripId).toBe(result.value.id);
    // Lo que hace el borrado en cascada por tripId al eliminar el original.
    for (const [id, file] of files.files) if (file.tripId === original.id) files.files.delete(id);
    expect(await (await files.get(cover.fileId))?.text()).toBe('jpeg!');
  });

  it('si el binario de la portada ya no está (respaldo sin adjuntos), la copia queda sin portada', async () => {
    const { original, duplicate, files } = setup(true);
    files.files.clear();
    const result = await duplicate.execute(original.id);
    expect(result.ok && result.value.definition.cover).toBeNull();
  });

  it('si no cabe la copia de la portada, no se duplica nada (TRIP_NOT_PERSISTED)', async () => {
    const { original, trips, duplicate, files } = setup(true);
    files.full = true;
    const result = await duplicate.execute(original.id);
    expect(!result.ok && result.error.code).toBe('TRIP_NOT_PERSISTED');
    expect(await trips.list()).toHaveLength(1);
  });
});

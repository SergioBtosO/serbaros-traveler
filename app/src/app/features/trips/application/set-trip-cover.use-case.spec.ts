import type { TripId } from '@/shared/kernel/domain/ids';
import { ImageCompressor, type ImageProfile } from '@/shared/kernel/application/image-compressor';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { ImmediateTransactionRunner } from '@/shared/kernel/testing/immediate-transaction-runner';
import { InMemoryFileStorage } from '@/shared/kernel/testing/in-memory-file-storage';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import type { Trip } from '../domain/trip';
import { InMemoryTripRepository } from '../testing/in-memory-trip-repository';
import { sampleTrip } from '../testing/trip-fixtures';
import { GetTripCoverQuery, SetTripCover } from './set-trip-cover.use-case';

class FakeCompressor extends ImageCompressor {
  readonly calls: ImageProfile[] = [];
  failWith: unknown = null;
  async compress(image: Blob, profile: ImageProfile): Promise<Blob> {
    this.calls.push(profile);
    if (this.failWith) throw this.failWith;
    return new Blob([await image.text(), '-jpeg'], { type: 'image/jpeg' });
  }
}

/** Error con la forma de `FileStorageError` (código estable), sin importar infrastructure. */
const fileError = (code: string) => Object.assign(new Error(code), { code });

function setup(trips: Trip[] = [sampleTrip(1)]) {
  const repo = new InMemoryTripRepository(trips);
  const files = new InMemoryFileStorage();
  const compressor = new FakeCompressor();
  const clock = new FixedClock('2026-11-28T12:00:00.000Z');
  const tx = new ImmediateTransactionRunner();
  const useCase = new SetTripCover(repo, files, compressor, new SequentialIdGenerator(), clock, tx);
  return {
    repo,
    files,
    compressor,
    useCase,
    query: new GetTripCoverQuery(files, repo),
    trip: trips[0]!,
  };
}

const jpeg = (text = 'foto') => new Blob([text], { type: 'image/jpeg' });

async function setCover(ctx: ReturnType<typeof setup>, trip: Trip, cover: Blob | null) {
  const result = await ctx.useCase.execute({
    tripId: trip.id,
    expectedVersion: trip.meta.version,
    cover,
  });
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

describe('SetTripCover (RN-07, ADR-017)', () => {
  it('prepare comprime con el perfil de portada', async () => {
    const ctx = setup();
    const prepared = await ctx.useCase.prepare(jpeg('original'));
    expect(prepared.ok && (await prepared.value.text())).toBe('original-jpeg');
    expect(ctx.compressor.calls).toEqual(['cover']);
  });

  it.each([
    ['FILE_TOO_LARGE', /15 MB/],
    ['FILE_MIME_NOT_ALLOWED', /JPEG, PNG o WebP/],
    ['IMAGE_DECODE_FAILED', /No se pudo leer la imagen/],
    ['IMAGE_TOO_MANY_PIXELS', /50 megapíxeles/],
  ])('prepare traduce %s a un mensaje para el usuario', async (code, message) => {
    const ctx = setup();
    ctx.compressor.failWith = fileError(code);
    const result = await ctx.useCase.prepare(jpeg());
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe(code);
      expect(result.error.message).toMatch(message);
    }
  });

  it('guarda el JPEG, deja el FileRef en el viaje y sube la versión', async () => {
    const ctx = setup();
    const trip = await setCover(ctx, ctx.trip, jpeg());
    expect(trip.definition.cover).toEqual({
      fileId: expect.any(String),
      mimeType: 'image/jpeg',
      sizeBytes: 4,
    });
    expect(trip.meta.version).toBe(ctx.trip.meta.version + 1);
    expect(trip.meta.updatedAt).toBe('2026-11-28T12:00:00.000Z');
    expect(await ctx.repo.get(trip.id)).toEqual(trip);
    expect(ctx.files.files.get(trip.definition.cover!.fileId)?.tripId).toBe(trip.id);
    expect(await (await ctx.query.execute(trip))?.text()).toBe('foto');
  });

  it('cambiar la portada borra la anterior y quitarla deja el viaje sin portada', async () => {
    const ctx = setup();
    const first = await setCover(ctx, ctx.trip, jpeg('uno'));
    const second = await setCover(ctx, first, jpeg('dos'));
    expect(ctx.files.files.has(first.definition.cover!.fileId)).toBe(false);
    expect(ctx.files.files.size).toBe(1);
    const removed = await setCover(ctx, second, null);
    expect(removed.definition.cover).toBeNull();
    expect(ctx.files.files.size).toBe(0);
    expect(await ctx.query.execute(removed)).toBeNull();
  });

  it('no borra la portada anterior si otro viaje (un duplicado) la sigue usando', async () => {
    const ctx = setup([sampleTrip(1), sampleTrip(2)]);
    const withCover = await setCover(ctx, ctx.trip, jpeg('compartida'));
    const shared = withCover.definition.cover!;
    const other = (await ctx.repo.get(sampleTrip(2).id))!;
    await ctx.repo.save({
      ...other,
      definition: { ...other.definition, cover: shared },
      meta: { ...other.meta, version: other.meta.version + 1 },
    });
    await setCover(ctx, withCover, null);
    expect(ctx.files.files.has(shared.fileId)).toBe(true);
  });

  it('si el viaje cambió en otra pestaña no escribe nada (O2)', async () => {
    const ctx = setup();
    const result = await ctx.useCase.execute({
      tripId: ctx.trip.id,
      expectedVersion: ctx.trip.meta.version - 1,
      cover: jpeg(),
    });
    expect(!result.ok && result.error.code).toBe('TRIP_CHANGED_ELSEWHERE');
    expect(ctx.files.files.size).toBe(0);
  });

  it('si el viaje no existe devuelve TRIP_NOT_FOUND', async () => {
    const ctx = setup([]);
    const result = await ctx.useCase.execute({
      tripId: sampleTrip(1).id,
      expectedVersion: 1,
      cover: jpeg(),
    });
    expect(!result.ok && result.error.code).toBe('TRIP_NOT_FOUND');
  });

  it('sin cuota devuelve FILE_QUOTA_EXCEEDED, no toca el viaje ni borra la portada que había', async () => {
    const ctx = setup();
    const withCover = await setCover(ctx, ctx.trip, jpeg('primera'));
    const put = vi.spyOn(ctx.files, 'put').mockRejectedValueOnce(fileError('FILE_QUOTA_EXCEEDED'));
    const result = await ctx.useCase.execute({
      tripId: withCover.id,
      expectedVersion: withCover.meta.version,
      cover: jpeg('segunda'),
    });
    expect(put).toHaveBeenCalled();
    expect(!result.ok && result.error.code).toBe('FILE_QUOTA_EXCEEDED');
    expect(!result.ok && result.error.message).toMatch(/No se ha borrado nada/);
    expect(await ctx.repo.get(withCover.id)).toEqual(withCover);
    expect(ctx.files.files.has(withCover.definition.cover!.fileId)).toBe(true);
  });

  it('la cuota que llega al guardar el viaje (al confirmar la transacción) también es FILE_QUOTA_EXCEEDED', async () => {
    const ctx = setup();
    ctx.repo.failWrites = true; // lanza QuotaExceededError
    const direct = await ctx.useCase.execute({
      tripId: ctx.trip.id,
      expectedVersion: ctx.trip.meta.version,
      cover: jpeg(),
    });
    expect(!direct.ok && direct.error.code).toBe('FILE_QUOTA_EXCEEDED');
    ctx.repo.failWrites = false;
    const wrapped = Object.assign(new Error('abort'), {
      name: 'AbortError',
      inner: new DOMException('', 'QuotaExceededError'),
    });
    vi.spyOn(ctx.repo, 'save').mockRejectedValueOnce(wrapped);
    const viaDexie = await ctx.useCase.execute({
      tripId: ctx.trip.id,
      expectedVersion: ctx.trip.meta.version,
      cover: jpeg(),
    });
    expect(!viaDexie.ok && viaDexie.error.code).toBe('FILE_QUOTA_EXCEEDED');
  });

  it('otro fallo al guardar el viaje es TRIP_NOT_PERSISTED', async () => {
    const ctx = setup();
    vi.spyOn(ctx.repo, 'save').mockRejectedValueOnce(new DOMException('', 'InvalidStateError'));
    const result = await ctx.useCase.execute({
      tripId: ctx.trip.id,
      expectedVersion: ctx.trip.meta.version,
      cover: jpeg(),
    });
    expect(!result.ok && result.error.code).toBe('TRIP_NOT_PERSISTED');
  });

  it('GetTripCoverQuery devuelve null si el binario no está (respaldo sin adjuntos) o no se puede leer', async () => {
    const ctx = setup();
    const trip = await setCover(ctx, ctx.trip, jpeg());
    ctx.files.files.clear();
    expect(await ctx.query.execute(trip)).toBeNull();
    vi.spyOn(ctx.files, 'get').mockRejectedValueOnce(new Error('cerrada'));
    expect(await ctx.query.execute(trip)).toBeNull();
  });

  it('GetTripCoverQuery.byId lee la portada por id; null si el viaje no existe o falla la lectura', async () => {
    const ctx = setup();
    const trip = await setCover(ctx, ctx.trip, jpeg());
    const blob = await ctx.query.byId(trip.id);
    expect(await blob?.text()).toBe('foto');
    expect(await ctx.query.byId('no-existe' as TripId)).toBeNull();
    vi.spyOn(ctx.repo, 'get').mockRejectedValueOnce(new Error('cerrada'));
    expect(await ctx.query.byId(trip.id)).toBeNull();
  });
});

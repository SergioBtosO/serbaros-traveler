import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { AgendaEntryId, FileId, RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { ImmediateTransactionRunner } from '@/shared/kernel/testing/immediate-transaction-runner';
import { InMemoryFileStorage } from '@/shared/kernel/testing/in-memory-file-storage';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import type { AgendaEntryDraft } from '../domain/agenda-entry';
import type { ScheduleItemKey } from '../domain/schedule-item-key';
import {
  FakeImageCompressor,
  InMemoryAgendaEntryRepository,
  InMemoryExperienceRepository,
} from '../testing/agenda-doubles';
import { AddAgendaEntry, RemoveAgendaEntry, UpdateAgendaEntry } from './agenda-entry.use-cases';
import {
  GetExperiencePhoto,
  RemoveExperiencePhoto,
  SetExperiencePhoto,
  UpdateExperience,
} from './experience.use-cases';

const T = 't1' as TripId;
const NIGHT: ScheduleItemKey = {
  kind: 'night',
  routeId: 'r1' as RouteId,
  stopId: 's1' as StopId,
  nightIndex: 0,
};
const DRAFT: AgendaEntryDraft = {
  date: '2027-06-02',
  time: '10:00',
  type: 'activity',
  title: 'Oceanário',
  location: 'Lisboa',
  notes: '',
};
/** Error con la forma de `FileStorageError` (código estable), sin importar infrastructure (DR-04). */
const fileError = (code: string) => Object.assign(new Error(code), { code });
const PHOTO_COMPRESSOR_CODES = [
  'FILE_MIME_NOT_ALLOWED',
  'FILE_MIME_MISMATCH',
  'FILE_TOO_LARGE',
  'IMAGE_DECODE_FAILED',
  'IMAGE_TOO_MANY_PIXELS',
] as const;
const PHOTO_STORAGE_CODES = [
  'FILE_QUOTA_EXCEEDED',
  'FILE_STORAGE_UNAVAILABLE',
  'FILE_MIME_MISMATCH',
  'FILE_TOO_LARGE',
] as const;
const jpeg = (size = 10) => new Blob([new Uint8Array(size)], { type: 'image/jpeg' });

function setup() {
  const entries = new InMemoryAgendaEntryRepository();
  const experiences = new InMemoryExperienceRepository();
  const files = new InMemoryFileStorage();
  const compressor = new FakeImageCompressor();
  const ids = new SequentialIdGenerator();
  const clock = new FixedClock();
  const tx = new ImmediateTransactionRunner();
  return {
    entries,
    experiences,
    files,
    compressor,
    clock,
    add: new AddAgendaEntry(entries, ids, clock),
    update: new UpdateAgendaEntry(entries, clock),
    remove: new RemoveAgendaEntry(entries, experiences, files, tx),
    rate: new UpdateExperience(experiences, clock),
    setPhoto: new SetExperiencePhoto(experiences, files, compressor, ids, tx, clock),
    removePhoto: new RemoveExperiencePhoto(experiences, files, tx, clock),
    getPhoto: new GetExperiencePhoto(files),
  };
}

describe('Entradas de agenda (M09, RN-48, RN-52)', () => {
  it('crea la entrada con la hora del formulario (10:00 por defecto) y versión 1', async () => {
    const { add, entries } = setup();
    const result = await add.execute(T, DRAFT);
    expect(result.ok && result.value).toMatchObject({ time: '10:00', meta: { version: 1 } });
    expect(entries.rows.size).toBe(1);
  });

  it('no guarda una entrada sin título', async () => {
    const { add, entries } = setup();
    const result = await add.execute(T, { ...DRAFT, title: '' });
    expect(!result.ok && result.error.code).toBe('AGENDA_ENTRY_TITLE_REQUIRED');
    expect(entries.rows.size).toBe(0);
  });

  it('edita subiendo la versión y avisa si la entrada ya no existe', async () => {
    const { add, update, clock } = setup();
    const created = await add.execute(T, DRAFT);
    if (!created.ok) throw new Error('fixture');
    clock.set('2026-11-29T08:00:00.000Z');
    const edited = await update.execute(created.value.tripId, created.value.id, {
      ...DRAFT,
      time: '',
    });
    expect(edited.ok && edited.value).toMatchObject({
      time: null,
      meta: { version: 2, updatedAt: '2026-11-29T08:00:00.000Z' },
    });
    const missing = await update.execute(T, 'nope' as AgendaEntryId, DRAFT);
    expect(!missing.ok && missing.error.code).toBe('AGENDA_ENTRY_NOT_FOUND');
  });

  it('el repositorio rechaza guardar sobre una versión que no es la anterior (O2)', async () => {
    const { add, update, entries } = setup();
    const created = await add.execute(T, DRAFT);
    if (!created.ok) throw new Error('fixture');
    const stale = created.value;
    await update.execute(stale.tripId, stale.id, { ...DRAFT, title: 'Otra pestaña' });
    await expect(entries.save({ ...stale, meta: { ...stale.meta, version: 2 } })).rejects.toThrow();
  });

  it('borrar la entrada borra también su experiencia y su foto', async () => {
    const { add, remove, setPhoto, rate, entries, experiences, files } = setup();
    const created = await add.execute(T, DRAFT);
    if (!created.ok) throw new Error('fixture');
    const key: ScheduleItemKey = { kind: 'entry', entryId: created.value.id };
    await rate.execute({ tripId: T, itemKey: key, patch: { rating: 4 } });
    await setPhoto.execute({ tripId: T, itemKey: key, image: jpeg() });
    expect(files.files.size).toBe(1);
    expect((await remove.execute(created.value.tripId, created.value.id)).ok).toBe(true);
    expect(entries.rows.size).toBe(0);
    expect(experiences.rows.size).toBe(0);
    expect(files.files.size).toBe(0);
    expect((await remove.execute(created.value.tripId, created.value.id)).ok).toBe(true);
  });
});

describe('Experiencias (M10, RN-49, RN-50)', () => {
  it('marca como hecho, pone nota y reseña; la segunda escritura sube la versión', async () => {
    const { rate } = setup();
    const first = await rate.execute({ tripId: T, itemKey: NIGHT, patch: { done: true } });
    expect(first.ok && first.value).toMatchObject({ done: true, meta: { version: 1 } });
    const second = await rate.execute({
      tripId: T,
      itemKey: NIGHT,
      patch: { rating: 5, review: 'Vistas al Tajo' },
    });
    expect(second.ok && second.value).toMatchObject({
      done: true,
      rating: 5,
      review: 'Vistas al Tajo',
      meta: { version: 2 },
    });
  });

  it('rechaza notas fuera de 1..5 sin guardar', async () => {
    const { rate, experiences } = setup();
    const result = await rate.execute({ tripId: T, itemKey: NIGHT, patch: { rating: 7 } });
    expect(!result.ok && result.error.code).toBe('EXPERIENCE_RATING_INVALID');
    expect(experiences.rows.size).toBe(0);
  });

  it('si se queda sin nada, la experiencia se borra', async () => {
    const { rate, experiences } = setup();
    await rate.execute({ tripId: T, itemKey: NIGHT, patch: { done: true } });
    await rate.execute({ tripId: T, itemKey: NIGHT, patch: { done: false } });
    expect(experiences.rows.size).toBe(0);
  });

  describe('foto (FileStorage + ImageCompressor, D-27)', () => {
    it('comprime con el perfil «photo» (960 px, 0,72) y guarda el FileRef', async () => {
      const { setPhoto, compressor, files, getPhoto } = setup();
      const result = await setPhoto.execute({ tripId: T, itemKey: NIGHT, image: jpeg(500) });
      expect(compressor.profiles).toEqual(['photo']);
      expect(result.ok && result.value.photo).toMatchObject({
        mimeType: 'image/jpeg',
        sizeBytes: 3,
      });
      const fileId = (result.ok && result.value.photo?.fileId) as FileId;
      expect(files.files.get(fileId)?.tripId).toBe(T);
      expect((await getPhoto.execute(T, fileId))?.size).toBe(3);
    });

    it('delega tipo y tamaño en el compresor: no filtra por el MIME declarado (M3)', async () => {
      const { setPhoto, compressor } = setup();
      // Un archivo sin `type` (algunos selectores de Android) es válido si sus magic bytes lo son.
      const untyped = new Blob([new Uint8Array([0xff, 0xd8, 0xff])]);
      expect((await setPhoto.execute({ tripId: T, itemKey: NIGHT, image: untyped })).ok).toBe(true);
      expect(compressor.profiles).toEqual(['photo']);
    });

    // Un test por código de `ImageCompressor` (ADR-017): llega tal cual y no se guarda nada.
    it.each(PHOTO_COMPRESSOR_CODES)(
      'si el compresor rechaza con %s, devuelve ese código sin guardar nada (M3)',
      async (code) => {
        const { setPhoto, compressor, files, rate, experiences } = setup();
        await rate.execute({ tripId: T, itemKey: NIGHT, patch: { rating: 4 } });
        compressor.failWith = fileError(code);
        const result = await setPhoto.execute({ tripId: T, itemKey: NIGHT, image: jpeg() });
        expect(!result.ok && result.error.code).toBe(code);
        expect(files.files.size).toBe(0);
        expect([...experiences.rows.values()][0]).toMatchObject({ rating: 4, photo: null });
      },
    );

    // Un test por código de `FileStorage.put` (ADR-017, D1c-1).
    it.each(PHOTO_STORAGE_CODES)(
      'si FileStorage rechaza con %s, devuelve ese código y no borra nada (M3)',
      async (code) => {
        const { setPhoto, files, experiences } = setup();
        const first = await setPhoto.execute({ tripId: T, itemKey: NIGHT, image: jpeg() });
        const kept = first.ok && first.value.photo?.fileId;
        vi.spyOn(files, 'put').mockRejectedValueOnce(fileError(code));
        const result = await setPhoto.execute({ tripId: T, itemKey: NIGHT, image: jpeg() });
        expect(!result.ok && result.error.code).toBe(code);
        expect([...files.files.keys()]).toEqual([kept]);
        expect([...experiences.rows.values()][0]?.photo?.fileId).toBe(kept);
      },
    );

    it('la cuota que llega al confirmar (QuotaExceededError, directo o en `inner`) es FILE_QUOTA_EXCEEDED (D1c-1)', async () => {
      const { setPhoto, experiences } = setup();
      const quota = new DOMException('', 'QuotaExceededError');
      vi.spyOn(experiences, 'save')
        .mockRejectedValueOnce(quota)
        .mockRejectedValueOnce(Object.assign(new Error('AbortError'), { inner: quota }));
      const direct = await setPhoto.execute({ tripId: T, itemKey: NIGHT, image: jpeg() });
      const viaDexie = await setPhoto.execute({ tripId: T, itemKey: NIGHT, image: jpeg() });
      expect(!direct.ok && direct.error.code).toBe('FILE_QUOTA_EXCEEDED');
      expect(!viaDexie.ok && viaDexie.error.code).toBe('FILE_QUOTA_EXCEEDED');
    });

    it('un fallo sin código sigue siendo un error visible (PHOTO_NOT_STORED o AGENDA_*)', async () => {
      const { setPhoto, compressor, files, experiences } = setup();
      compressor.fail = true;
      const compress = await setPhoto.execute({ tripId: T, itemKey: NIGHT, image: jpeg() });
      expect(!compress.ok && compress.error.code).toBe('PHOTO_NOT_STORED');
      compressor.fail = false;
      files.full = true; // Error sin `code` ni `name` de cuota
      const put = await setPhoto.execute({ tripId: T, itemKey: NIGHT, image: jpeg() });
      expect(!put.ok && put.error.code).toBe('PHOTO_NOT_STORED');
      files.full = false;
      vi.spyOn(experiences, 'save').mockRejectedValueOnce(
        new ConcurrencyConflictError('Experience', 'x'),
      );
      const record = await setPhoto.execute({ tripId: T, itemKey: NIGHT, image: jpeg() });
      expect(!record.ok && record.error.code).toBe('AGENDA_CHANGED_ELSEWHERE');
    });

    it('cambiar la foto borra la anterior; quitarla borra el binario', async () => {
      const { setPhoto, removePhoto, files, experiences } = setup();
      await setPhoto.execute({ tripId: T, itemKey: NIGHT, image: jpeg() });
      const second = await setPhoto.execute({ tripId: T, itemKey: NIGHT, image: jpeg() });
      expect(files.files.size).toBe(1);
      expect([...files.files.keys()]).toEqual([second.ok && second.value.photo?.fileId]);
      await removePhoto.execute(T, NIGHT);
      expect(files.files.size).toBe(0);
      expect(experiences.rows.size).toBe(0);
    });
  });
});

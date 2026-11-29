import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { Clock } from '../../kernel/application/clock';
import type { FileId, TripId } from '../../kernel/domain/ids';
import { FixedClock } from '../../kernel/testing/fixed-clock';
import { InMemoryFileStorage } from '../../kernel/testing/in-memory-file-storage';
import { FilesDbTables } from '../db/files-tables';
import { TravelerDb } from '../db/traveler-db';
import { FileStorageError, type FileErrorCode } from './file-errors';
import { FILE_LIMITS } from './file-limits';
import { IndexedDbFileStorage } from './indexed-db-file-storage';
import { StorageEstimator, type StorageEstimateSnapshot } from './storage-estimator';
import { useBlobSafeStructuredClone } from './testing/blob-safe-clone';
import { fileStorageContract } from './testing/file-storage-contract';
import { syntheticFile, textFile } from './testing/synthetic-files';

class FakeEstimator extends StorageEstimator {
  snapshot: StorageEstimateSnapshot = { usageBytes: 1_000, quotaBytes: 500 * 1024 * 1024 };
  persistCalls = 0;
  override async estimate(): Promise<StorageEstimateSnapshot> {
    return this.snapshot;
  }
  override async persist(): Promise<boolean> {
    this.persistCalls++;
    return true;
  }
}

let dbCount = 0;
function setup() {
  const db = new TravelerDb(`files-${++dbCount}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  const estimator = new FakeEstimator();
  const storage = Injector.create({
    providers: [
      { provide: FilesDbTables, useValue: db },
      { provide: Clock, useValue: new FixedClock('2026-11-28T10:00:00.000Z') },
      { provide: StorageEstimator, useValue: estimator },
      { provide: IndexedDbFileStorage, useClass: IndexedDbFileStorage },
    ],
  }).get(IndexedDbFileStorage);
  return { db, estimator, storage };
}

const fileId = '00000000-0000-4000-8000-000000000001' as FileId;
const otherId = '00000000-0000-4000-8000-000000000002' as FileId;
const tripId = 'trip-1' as TripId;

async function failure(promise: Promise<unknown>): Promise<FileStorageError> {
  const error = await promise.then(
    () => null,
    (cause: unknown) => cause,
  );
  expect(error).toBeInstanceOf(FileStorageError);
  return error as FileStorageError;
}

const expectCode = async (promise: Promise<unknown>, code: FileErrorCode) =>
  expect((await failure(promise)).code).toBe(code);

useBlobSafeStructuredClone();

fileStorageContract('IndexedDbFileStorage (fake-indexeddb)', () => {
  const { storage, estimator } = setup();
  return { storage, fillUp: () => (estimator.snapshot = { usageBytes: 100, quotaBytes: 100 }) };
});

fileStorageContract('InMemoryFileStorage (doble de los casos de uso)', () => {
  const storage = new InMemoryFileStorage();
  return { storage, fillUp: () => (storage.full = true) };
});

describe('IndexedDbFileStorage (ADR-017, D-27, D1c-1)', () => {
  it('guarda el registro con tripId, tipo real, tamaño y fecha para el borrado en cascada', async () => {
    const { db, storage } = setup();
    await storage.put({ fileId, tripId, mimeType: 'image/png', blob: syntheticFile('image/png') });
    expect(await db.files.get(fileId)).toMatchObject({
      id: fileId,
      tripId,
      mimeType: 'image/png',
      sizeBytes: 64,
      createdAt: '2026-11-28T10:00:00.000Z',
    });
  });

  it('rechaza lo que no es JPEG, PNG, WebP ni PDF por sus magic bytes, aunque diga ser image/jpeg', async () => {
    const { db, storage } = setup();
    await expectCode(
      storage.put({ fileId, tripId, mimeType: 'image/jpeg', blob: textFile() }),
      'FILE_MIME_NOT_ALLOWED',
    );
    expect(await db.files.count()).toBe(0);
  });

  it('rechaza un MIME declarado fuera de la lista (text/html)', async () => {
    const { storage } = setup();
    const blob = syntheticFile('image/png');
    await expectCode(
      storage.put({ fileId, tripId, mimeType: 'text/html' as 'image/png', blob }),
      'FILE_MIME_NOT_ALLOWED',
    );
  });

  it('rechaza un PNG que se declara JPEG (el MIME debe coincidir con el contenido)', async () => {
    const { storage } = setup();
    const error = await failure(
      storage.put({ fileId, tripId, mimeType: 'image/jpeg', blob: syntheticFile('image/png') }),
    );
    expect(error.code).toBe('FILE_MIME_MISMATCH');
    expect(error.details).toEqual({ declared: 'image/jpeg', detected: 'image/png' });
    expect(error.recoverable).toBe(true);
  });

  it('acepta una imagen de 15 MB justos y rechaza un byte más', async () => {
    const { storage } = setup();
    const limit = FILE_LIMITS.imageInputBytes;
    const webp = (size: number) => syntheticFile('image/webp', size);
    await storage.put({ fileId, tripId, mimeType: 'image/webp', blob: webp(limit) });
    const error = await failure(
      storage.put({ fileId: otherId, tripId, mimeType: 'image/webp', blob: webp(limit + 1) }),
    );
    expect(error.code).toBe('FILE_TOO_LARGE');
    expect(error.details).toEqual({ sizeBytes: limit + 1, limitBytes: limit });
  });

  it('acepta un PDF de 5 MB justos y rechaza uno mayor (recibos, D-27)', async () => {
    const { storage } = setup();
    const limit = FILE_LIMITS.receiptBytes;
    const pdf = (size: number) => syntheticFile('application/pdf', size);
    await storage.put({ fileId, tripId, mimeType: 'application/pdf', blob: pdf(limit) });
    await expectCode(
      storage.put({ fileId: otherId, tripId, mimeType: 'application/pdf', blob: pdf(limit + 1) }),
      'FILE_TOO_LARGE',
    );
  });

  it('avisa de la cuota antes de escribir si el navegador dice que no cabe (D1c-1)', async () => {
    const { db, storage, estimator } = setup();
    const used = 10 * 1024 * 1024;
    estimator.snapshot = { usageBytes: used, quotaBytes: used + 100 };
    const error = await failure(
      storage.put({ fileId, tripId, mimeType: 'image/jpeg', blob: syntheticFile('image/jpeg') }),
    );
    expect(error.code).toBe('FILE_QUOTA_EXCEEDED');
    expect(error.details).toMatchObject({ usageBytes: used, sizeBytes: 64 });
    expect(await db.files.count()).toBe(0);
  });

  it('traduce el QuotaExceededError del navegador, directo o envuelto por Dexie', async () => {
    const wrapped = Object.assign(new Error('abort'), {
      name: 'AbortError',
      inner: new DOMException('', 'QuotaExceededError'),
    });
    for (const thrown of [new DOMException('lleno', 'QuotaExceededError'), wrapped]) {
      const { db, storage, estimator } = setup();
      estimator.snapshot = { usageBytes: null, quotaBytes: null };
      vi.spyOn(db.files, 'put').mockRejectedValueOnce(thrown);
      const error = await failure(
        storage.put({ fileId, tripId, mimeType: 'image/jpeg', blob: syntheticFile('image/jpeg') }),
      );
      expect(error.code).toBe('FILE_QUOTA_EXCEEDED');
      expect(error.cause).toBe(thrown);
    }
  });

  it('cualquier otro fallo de IndexedDB es FILE_STORAGE_UNAVAILABLE, también al leer y borrar', async () => {
    const { db, storage } = setup();
    vi.spyOn(db.files, 'put').mockRejectedValueOnce(new DOMException('', 'InvalidStateError'));
    vi.spyOn(db.files, 'get').mockRejectedValueOnce(new Error('cerrada'));
    vi.spyOn(db.files, 'delete').mockRejectedValueOnce(new Error('cerrada'));
    const blob = syntheticFile('image/jpeg');
    await expectCode(
      storage.put({ fileId, tripId, mimeType: 'image/jpeg', blob }),
      'FILE_STORAGE_UNAVAILABLE',
    );
    await expectCode(storage.get(fileId), 'FILE_STORAGE_UNAVAILABLE');
    await expectCode(storage.delete(fileId), 'FILE_STORAGE_UNAVAILABLE');
  });

  it('pide almacenamiento persistente una sola vez y usage informa la cuota del navegador', async () => {
    const { storage, estimator } = setup();
    for (const id of [fileId, otherId]) {
      await storage.put({
        fileId: id,
        tripId,
        mimeType: 'image/jpeg',
        blob: syntheticFile('image/jpeg'),
      });
    }
    expect(estimator.persistCalls).toBe(1);
    expect(await storage.usage()).toEqual({ usedBytes: 128, quotaBytes: 500 * 1024 * 1024 });
  });

  it('funciona dentro de una transacción de Dexie y se deshace con ella', async () => {
    const { db, storage } = setup();
    const blob = syntheticFile('image/jpeg');
    await db.transaction('rw', db.tables, () =>
      storage.put({ fileId, tripId, mimeType: 'image/jpeg', blob }),
    );
    expect(await db.files.count()).toBe(1);

    await expect(
      db.transaction('rw', db.tables, async () => {
        await storage.put({ fileId: otherId, tripId, mimeType: 'image/jpeg', blob });
        throw new Error('falla el caso de uso');
      }),
    ).rejects.toThrow('falla el caso de uso');
    expect(await storage.get(otherId)).toBeNull();
  });
});

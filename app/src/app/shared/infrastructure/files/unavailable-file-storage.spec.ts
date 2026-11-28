import type { FileStorage } from '../../kernel/application/file-storage';
import type { FileId, TripId } from '../../kernel/domain/ids';
import {
  FileStorageUnavailableError,
  UnavailableFileStorage,
  UnavailableImageCompressor,
} from './unavailable-file-storage';

describe('Adjuntos provisionales (arranque de S05, ADR-017)', () => {
  it('leer no encuentra nada y escribir o comprimir falla de forma explícita', async () => {
    const storage: FileStorage = new UnavailableFileStorage();
    expect(await storage.get('f1' as FileId)).toBeNull();
    await expect(storage.delete('f1' as FileId)).resolves.toBeUndefined();
    expect(await storage.usage()).toEqual({ usedBytes: 0, quotaBytes: null });
    const blob = new Blob(['x'], { type: 'image/jpeg' });
    await expect(
      storage.put({ fileId: 'f1' as FileId, tripId: 't1' as TripId, mimeType: 'image/jpeg', blob }),
    ).rejects.toBeInstanceOf(FileStorageUnavailableError);
    await expect(new UnavailableImageCompressor().compress()).rejects.toBeInstanceOf(
      FileStorageUnavailableError,
    );
  });
});

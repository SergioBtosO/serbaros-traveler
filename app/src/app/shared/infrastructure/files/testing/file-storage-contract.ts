import type { FileStorage } from '../../../kernel/application/file-storage';
import type { FileId, TripId } from '../../../kernel/domain/ids';
import { blobBytes, syntheticFile } from './synthetic-files';

export interface FileStorageContractSubject {
  readonly storage: FileStorage;
  /** Hace que la siguiente escritura falle por cuota, como el navegador lleno. */
  readonly fillUp: () => void;
}

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}` as FileId;
const trip = 'trip-1' as TripId;

/**
 * Tests de contrato del puerto `FileStorage` (ADR-017). Cualquier adaptador (IndexedDB hoy; HTTP/S3 en
 * V2, Capacitor Filesystem en V3) y el doble en memoria deben pasarlos. Solo prueban lo que promete el
 * puerto: lo que se lee es lo que se guardó, borrar es idempotente, `usage` suma y una escritura que
 * falla por cuota no borra nada de lo que ya había. La validación de MIME y topes es de cada adaptador.
 */
export function fileStorageContract(
  name: string,
  setup: () => FileStorageContractSubject | Promise<FileStorageContractSubject>,
): void {
  describe(`Contrato FileStorage: ${name}`, () => {
    it('put devuelve el FileRef y get devuelve los mismos bytes', async () => {
      const { storage } = await setup();
      const blob = syntheticFile('image/jpeg', 300);
      const ref = await storage.put({ fileId: id(1), tripId: trip, mimeType: 'image/jpeg', blob });
      expect(ref).toEqual({ fileId: id(1), mimeType: 'image/jpeg', sizeBytes: 300 });
      const read = await storage.get(id(1));
      expect(read).not.toBeNull();
      expect(await blobBytes(read!)).toEqual(await blobBytes(blob));
    });

    it('get de un id que no existe devuelve null', async () => {
      const { storage } = await setup();
      expect(await storage.get(id(9))).toBeNull();
    });

    it('put con el mismo id sustituye el binario', async () => {
      const { storage } = await setup();
      await storage.put({
        fileId: id(1),
        tripId: trip,
        mimeType: 'image/jpeg',
        blob: syntheticFile('image/jpeg', 100),
      });
      const pdf = syntheticFile('application/pdf', 50);
      await storage.put({ fileId: id(1), tripId: trip, mimeType: 'application/pdf', blob: pdf });
      expect((await storage.get(id(1)))?.size).toBe(50);
      expect((await storage.usage()).usedBytes).toBe(50);
    });

    it('delete es idempotente y deja de encontrarse', async () => {
      const { storage } = await setup();
      const blob = syntheticFile('image/png', 10);
      await storage.put({ fileId: id(1), tripId: trip, mimeType: 'image/png', blob });
      await storage.delete(id(1));
      await expect(storage.delete(id(1))).resolves.toBeUndefined();
      expect(await storage.get(id(1))).toBeNull();
    });

    it('usage suma los bytes guardados', async () => {
      const { storage } = await setup();
      expect((await storage.usage()).usedBytes).toBe(0);
      await storage.put({
        fileId: id(1),
        tripId: trip,
        mimeType: 'image/webp',
        blob: syntheticFile('image/webp', 120),
      });
      await storage.put({
        fileId: id(2),
        tripId: trip,
        mimeType: 'application/pdf',
        blob: syntheticFile('application/pdf', 30),
      });
      const usage = await storage.usage();
      expect(usage.usedBytes).toBe(150);
      expect(usage.quotaBytes === null || usage.quotaBytes > 0).toBe(true);
    });

    it('si no hay cuota, put falla y lo ya guardado sigue intacto (nunca se borra para hacer hueco)', async () => {
      const { storage, fillUp } = await setup();
      const first = syntheticFile('image/jpeg', 80);
      await storage.put({ fileId: id(1), tripId: trip, mimeType: 'image/jpeg', blob: first });
      fillUp();
      await expect(
        storage.put({
          fileId: id(2),
          tripId: trip,
          mimeType: 'image/jpeg',
          blob: syntheticFile('image/jpeg', 80),
        }),
      ).rejects.toThrow();
      expect(await storage.get(id(2))).toBeNull();
      expect(await blobBytes((await storage.get(id(1)))!)).toEqual(await blobBytes(first));
    });
  });
}

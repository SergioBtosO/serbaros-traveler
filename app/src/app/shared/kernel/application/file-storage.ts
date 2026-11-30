import type { FileRef, FileMimeType } from '../domain/file-ref';
import type { FileId, TripId } from '../domain/ids';

/** Lo que se guarda: el binario ya validado (y comprimido si es imagen) de un viaje. */
export interface FileToStore {
  readonly fileId: FileId;
  readonly tripId: TripId;
  readonly mimeType: FileMimeType;
  readonly blob: Blob;
}

/** Espacio usado por los adjuntos y cuota del navegador, si la conoce (`navigator.storage.estimate`). */
export interface FileStorageUsage {
  readonly usedBytes: number;
  readonly quotaBytes: number | null;
}

/**
 * Puerto de salida del almacén de adjuntos (ADR-017): portadas, fotos de experiencias y recibos.
 * Las entidades solo guardan el `FileRef` que devuelve `put`. Nunca hay borrado automático por cuota:
 * si no cabe, `put` lanza y el caso de uso lo traduce a un error visible.
 * Adaptador V1: `IndexedDbFileStorage` (tabla `files`, TV1-034), que comprueba el MIME real y los
 * topes de D-27. Los fallos llevan un `code` estable (`FILE_QUOTA_EXCEEDED`, `FILE_TOO_LARGE`…) que
 * application lee sin importar infrastructure. Contrato en `shared/infrastructure/files/testing/`.
 * `put` y `delete` pueden ir dentro de `TransactionRunner.run`; comprimir se hace antes, fuera de la
 * transacción (`ImageCompressor`).
 */
export abstract class FileStorage {
  abstract put(file: FileToStore): Promise<FileRef>;
  abstract get(fileId: FileId): Promise<Blob | null>;
  /** Idempotente. */
  abstract delete(fileId: FileId): Promise<void>;
  abstract usage(): Promise<FileStorageUsage>;
}

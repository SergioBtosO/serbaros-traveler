import { FileStorage, type FileStorageUsage, type FileToStore } from '../application/file-storage';
import type { FileRef } from '../domain/file-ref';
import type { FileId } from '../domain/ids';

/** Doble de FileStorage en memoria para tests de casos de uso (fotos, portadas, recibos). */
export class InMemoryFileStorage extends FileStorage {
  readonly files = new Map<FileId, FileToStore>();
  /** Si es `true`, `put` falla como si no hubiera cuota (ADR-017: nunca se borra nada para hacer sitio). */
  full = false;

  async put(file: FileToStore): Promise<FileRef> {
    if (this.full) throw new Error('QuotaExceededError');
    this.files.set(file.fileId, file);
    return { fileId: file.fileId, mimeType: file.mimeType, sizeBytes: file.blob.size };
  }

  async get(fileId: FileId): Promise<Blob | null> {
    return this.files.get(fileId)?.blob ?? null;
  }

  async delete(fileId: FileId): Promise<void> {
    this.files.delete(fileId);
  }

  async usage(): Promise<FileStorageUsage> {
    let usedBytes = 0;
    for (const file of this.files.values()) usedBytes += file.blob.size;
    return { usedBytes, quotaBytes: null };
  }
}

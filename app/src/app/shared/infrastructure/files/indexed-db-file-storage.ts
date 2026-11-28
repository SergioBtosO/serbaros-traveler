import { Injectable, inject } from '@angular/core';
import { Clock } from '../../kernel/application/clock';
import {
  FileStorage,
  type FileStorageUsage,
  type FileToStore,
} from '../../kernel/application/file-storage';
import { FILE_MIME_TYPES, type FileRef } from '../../kernel/domain/file-ref';
import type { FileId } from '../../kernel/domain/ids';
import { FilesDbTables, awaitOutsideIndexedDb, type FileRecord } from '../db/files-tables';
import { FileStorageError } from './file-errors';
import { storageLimitFor } from './file-limits';
import { sniffBlob } from './mime-sniffer';
import { StorageEstimator } from './storage-estimator';

/** Margen que se deja libre al comprobar la cuota antes de escribir (índices, otras tablas). */
const QUOTA_HEADROOM_BYTES = 1024 * 1024;

const errorName = (cause: unknown): string | undefined =>
  cause && typeof cause === 'object' && 'name' in cause ? String(cause.name) : undefined;

/** Dexie envuelve el error del navegador; la cuota puede venir directa o como `inner`. */
function isQuotaError(cause: unknown): boolean {
  if (errorName(cause) === 'QuotaExceededError') return true;
  const inner = cause && typeof cause === 'object' && 'inner' in cause ? cause.inner : undefined;
  return errorName(inner) === 'QuotaExceededError';
}

const isAllowedMime = (mimeType: string): boolean =>
  (FILE_MIME_TYPES as readonly string[]).includes(mimeType);

/**
 * Adaptador real de `FileStorage` sobre la tabla `files` de IndexedDB (ADR-017, TV1-034).
 * - Antes de escribir comprueba el tipo real por *magic bytes*, que coincida con el declarado y el tope
 *   de D-27. Si algo falla lanza `FileStorageError` y no escribe nada.
 * - Si el navegador no tiene sitio lanza `FILE_QUOTA_EXCEEDED` (D1c-1). **Nunca borra nada** para hacer
 *   hueco, al contrario que el legacy, que tiraba las portadas grandes.
 * - `put` y `delete` solo esperan a IndexedDB, así que pueden ir dentro de `TransactionRunner.run`.
 *   La lectura de cabecera y `navigator.storage` se esperan con `awaitOutsideIndexedDb`, que mantiene
 *   viva la transacción de Dexie si la hay.
 * - Los binarios no salen en el respaldo: el export (data-portability) no lee esta tabla (D-27).
 */
@Injectable()
export class IndexedDbFileStorage extends FileStorage {
  private readonly db = inject(FilesDbTables);
  private readonly clock = inject(Clock);
  private readonly estimator = inject(StorageEstimator);
  private persistRequested = false;

  async put(file: FileToStore): Promise<FileRef> {
    const { blob, mimeType } = file;
    if (!isAllowedMime(mimeType)) {
      throw new FileStorageError('FILE_MIME_NOT_ALLOWED', { declared: mimeType });
    }
    const detected = await awaitOutsideIndexedDb(sniffBlob(blob));
    if (!detected) {
      throw new FileStorageError('FILE_MIME_NOT_ALLOWED', { declared: mimeType, detected });
    }
    if (detected !== mimeType) {
      throw new FileStorageError('FILE_MIME_MISMATCH', { declared: mimeType, detected });
    }
    const limitBytes = storageLimitFor(detected);
    if (blob.size > limitBytes) {
      throw new FileStorageError('FILE_TOO_LARGE', { sizeBytes: blob.size, limitBytes });
    }
    await this.ensureRoomFor(blob.size);

    const record: FileRecord = {
      id: file.fileId,
      tripId: file.tripId,
      mimeType: detected,
      sizeBytes: blob.size,
      blob,
      createdAt: this.clock.now(),
    };
    try {
      await this.db.files.put(record);
    } catch (cause) {
      if (isQuotaError(cause)) throw await this.quotaError(cause);
      throw new FileStorageError('FILE_STORAGE_UNAVAILABLE', {}, { cause });
    }
    return { fileId: file.fileId, mimeType: detected, sizeBytes: blob.size };
  }

  async get(fileId: FileId): Promise<Blob | null> {
    try {
      return (await this.db.files.get(fileId))?.blob ?? null;
    } catch (cause) {
      throw new FileStorageError('FILE_STORAGE_UNAVAILABLE', {}, { cause });
    }
  }

  async delete(fileId: FileId): Promise<void> {
    try {
      await this.db.files.delete(fileId);
    } catch (cause) {
      throw new FileStorageError('FILE_STORAGE_UNAVAILABLE', {}, { cause });
    }
  }

  async usage(): Promise<FileStorageUsage> {
    let usedBytes = 0;
    try {
      await this.db.files.each((record) => {
        usedBytes += record.sizeBytes;
      });
    } catch (cause) {
      throw new FileStorageError('FILE_STORAGE_UNAVAILABLE', {}, { cause });
    }
    const { quotaBytes } = await this.estimator.estimate();
    return { usedBytes, quotaBytes };
  }

  /**
   * Aviso de cuota antes de escribir (D1c-1): si el navegador dice que no cabe, se falla sin intentarlo.
   * Si no lo sabe, se intenta y se traduce el `QuotaExceededError` del navegador. La primera escritura
   * pide además almacenamiento persistente (ADR-017), sin esperar a que el usuario responda.
   */
  private async ensureRoomFor(sizeBytes: number): Promise<void> {
    if (!this.persistRequested) {
      this.persistRequested = true;
      void this.estimator.persist();
    }
    const { usageBytes, quotaBytes } = await awaitOutsideIndexedDb(this.estimator.estimate());
    if (usageBytes === null || quotaBytes === null) return;
    if (usageBytes + sizeBytes + QUOTA_HEADROOM_BYTES > quotaBytes) {
      throw new FileStorageError('FILE_QUOTA_EXCEEDED', { sizeBytes, usageBytes, quotaBytes });
    }
  }

  /**
   * La transacción puede estar ya abortada: si esperar a `estimate` falla, el error de cuota sale igual,
   * sin cifras, para que ningún otro error lo tape (QA de TV1-034).
   */
  private async quotaError(cause: unknown): Promise<FileStorageError> {
    let snapshot: { usageBytes: number | null; quotaBytes: number | null } = {
      usageBytes: null,
      quotaBytes: null,
    };
    try {
      snapshot = await awaitOutsideIndexedDb(this.estimator.estimate());
    } catch {
      // Sin cifras.
    }
    return new FileStorageError('FILE_QUOTA_EXCEEDED', snapshot, { cause });
  }
}

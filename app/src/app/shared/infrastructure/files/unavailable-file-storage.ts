import { Injectable } from '@angular/core';
import { FileStorage, type FileStorageUsage } from '../../kernel/application/file-storage';
import { ImageCompressor } from '../../kernel/application/image-compressor';
import type { FileRef } from '../../kernel/domain/file-ref';

/** Error de los adaptadores provisionales: los adjuntos aún no están disponibles (TV1-034). */
export class FileStorageUnavailableError extends Error {
  override readonly name = 'FileStorageUnavailableError';
  constructor() {
    super('FILE_STORAGE_UNAVAILABLE');
  }
}

/*
 * Adaptadores provisionales del arranque de S05 (ADR-017). Leer responde «no hay nada»; escribir o
 * comprimir lanza `FileStorageUnavailableError`, para que nadie crea que guardó un adjunto. La sesión de
 * fotos (TV1-034) los sustituye en `shared-infrastructure.providers.ts` por `IndexedDbFileStorage` y
 * `CanvasImageCompressor` y borra este archivo.
 */

@Injectable()
export class UnavailableFileStorage extends FileStorage {
  async put(): Promise<FileRef> {
    throw new FileStorageUnavailableError();
  }
  async get(): Promise<Blob | null> {
    return null;
  }
  async delete(): Promise<void> {
    // No hay nada guardado.
  }
  async usage(): Promise<FileStorageUsage> {
    return { usedBytes: 0, quotaBytes: null };
  }
}

@Injectable()
export class UnavailableImageCompressor extends ImageCompressor {
  async compress(): Promise<Blob> {
    throw new FileStorageUnavailableError();
  }
}

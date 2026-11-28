import type { FileMimeType } from '../../kernel/domain/file-ref';

/**
 * Códigos estables de los adaptadores de adjuntos (ADR-017). Los casos de uso los leen de `error.code`
 * sin importar esta clase (DR-04: application no importa infrastructure) y los traducen a un mensaje.
 * Todos son recuperables: nada se ha escrito y lo que ya estaba guardado sigue intacto.
 * - `FILE_MIME_NOT_ALLOWED`: los *magic bytes* no son JPEG, PNG, WebP ni PDF.
 * - `FILE_MIME_MISMATCH`: el MIME declarado no coincide con el contenido.
 * - `FILE_TOO_LARGE`: supera el tope de D-27 (15 MB imagen, 5 MB PDF).
 * - `FILE_QUOTA_EXCEEDED`: el navegador no tiene sitio (D1c-1). **No se borra nada para hacer hueco.**
 * - `FILE_STORAGE_UNAVAILABLE`: IndexedDB no se puede abrir (modo privado, bloqueo, esquema más nuevo).
 * - `IMAGE_TOO_MANY_PIXELS`: la imagen declara más de 50 MP; decodificarla podría tumbar la pestaña.
 * - `IMAGE_DECODE_FAILED`: el navegador no pudo decodificar la imagen (archivo dañado o formato raro).
 */
export type FileErrorCode =
  | 'FILE_MIME_NOT_ALLOWED'
  | 'FILE_MIME_MISMATCH'
  | 'FILE_TOO_LARGE'
  | 'FILE_QUOTA_EXCEEDED'
  | 'FILE_STORAGE_UNAVAILABLE'
  | 'IMAGE_TOO_MANY_PIXELS'
  | 'IMAGE_DECODE_FAILED';

export interface FileErrorDetails {
  readonly sizeBytes?: number;
  readonly limitBytes?: number;
  readonly pixels?: number;
  readonly limitPixels?: number;
  readonly declared?: string;
  readonly detected?: FileMimeType | null;
  /** Con `FILE_QUOTA_EXCEEDED`: lo que dice `navigator.storage.estimate()`, si lo sabe. */
  readonly usageBytes?: number | null;
  readonly quotaBytes?: number | null;
}

export class FileStorageError extends Error {
  override readonly name = 'FileStorageError';
  readonly recoverable = true;

  constructor(
    readonly code: FileErrorCode,
    readonly details: FileErrorDetails = {},
    options?: { cause?: unknown },
  ) {
    super(code, options);
  }
}

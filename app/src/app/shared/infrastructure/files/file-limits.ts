import type { FileMimeType } from '../../kernel/domain/file-ref';

const MB = 1024 * 1024;

/**
 * Topes de D-27 (ADR-017). Portadas y fotos: hasta 15 MB **antes** de recomprimir, así que una imagen
 * ya comprimida nunca llega a tanto. Recibos: hasta 5 MB (PDF tal cual; las imágenes se comprimen).
 * `IndexedDbFileStorage` aplica el tope por tipo como última barrera; `CanvasImageCompressor` aplica el
 * de entrada de imagen. El tope de 5 MB de un recibo en imagen lo aplica el flujo de recibos (S06).
 */
export const FILE_LIMITS = {
  imageInputBytes: 15 * MB,
  receiptBytes: 5 * MB,
  /** 50 MP: una foto de móvil de 48 MP cabe; más reservaría gigas de memoria al decodificar. */
  imageMaxPixels: 50_000_000,
} as const;

/** Tope que acepta el almacén para cada tipo real. */
export const storageLimitFor = (mimeType: FileMimeType): number =>
  mimeType === 'application/pdf' ? FILE_LIMITS.receiptBytes : FILE_LIMITS.imageInputBytes;

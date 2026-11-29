import { Injectable, inject } from '@angular/core';
import {
  IMAGE_PROFILES,
  ImageCompressor,
  type ImageProfile,
} from '../../kernel/application/image-compressor';
import { FileStorageError } from './file-errors';
import { FILE_LIMITS } from './file-limits';
import { DIMENSIONS_SCAN_BYTES, readImageDimensions, type PixelSize } from './image-dimensions';
import { readBytes, sniffBlob } from './mime-sniffer';
import { ImageCodec, type DecodedImage } from './image-codec';

export interface Size {
  readonly width: number;
  readonly height: number;
}

/**
 * Tamaño final dentro de `max` conservando la proporción, como el legacy (l. 8190 y 13066): no amplía
 * nunca y redondea cada lado. Un lado nunca baja de 1 px (una imagen de 10000×1 a 960 px).
 */
export function fitWithin(size: Size, max: Size): Size {
  const { width, height } = size;
  if (width <= max.width && height <= max.height) return { width, height };
  const ratio = Math.min(max.width / width, max.height / height);
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

const RECOMPRESSIBLE = ['image/jpeg', 'image/png', 'image/webp'] as const;

function assertPixels(size: PixelSize): void {
  const pixels = size.width * size.height;
  if (pixels > FILE_LIMITS.imageMaxPixels) {
    throw new FileStorageError('IMAGE_TOO_MANY_PIXELS', {
      pixels,
      limitPixels: FILE_LIMITS.imageMaxPixels,
    });
  }
}

/**
 * Adaptador real de `ImageCompressor` (ADR-017, TV1-034). Se llama **antes** de la transacción.
 * - Entrada: JPEG, PNG o WebP por *magic bytes* y ≤ 15 MB (D-27). Si no, `FileStorageError`.
 * - Salida: JPEG dentro del perfil (portada 1280×800 a 0,8; foto 960 px a 0,72, RN-50).
 * - Siempre pasa por canvas, aunque el JPEG ya quepa: así se quitan los metadatos EXIF (ubicación GPS,
 *   cámara), como hacía el legacy (ADR-007, minimización).
 * - Antes de decodificar lee el tamaño de la cabecera y rechaza más de 50 MP (`IMAGE_TOO_MANY_PIXELS`):
 *   un PNG de 15 MB puede declarar 30000×30000 y tumbar la pestaña al decodificarlo.
 * - Si el navegador no puede decodificarla (`createImageBitmap`, o `<img>` donde no exista),
 *   lanza `IMAGE_DECODE_FAILED`, que es recuperable: no se guarda nada y se puede elegir otra imagen.
 */
@Injectable()
export class CanvasImageCompressor extends ImageCompressor {
  private readonly codec = inject(ImageCodec);

  async compress(image: Blob, profile: ImageProfile): Promise<Blob> {
    if (image.size > FILE_LIMITS.imageInputBytes) {
      throw new FileStorageError('FILE_TOO_LARGE', {
        sizeBytes: image.size,
        limitBytes: FILE_LIMITS.imageInputBytes,
      });
    }
    const detected = await sniffBlob(image);
    if (!detected || !(RECOMPRESSIBLE as readonly string[]).includes(detected)) {
      throw new FileStorageError('FILE_MIME_NOT_ALLOWED', { declared: image.type, detected });
    }

    const declared = readImageDimensions(await readBytes(image, DIMENSIONS_SCAN_BYTES), detected);
    if (declared) assertPixels(declared);

    const { maxWidth, maxHeight, quality } = IMAGE_PROFILES[profile];
    let decoded: DecodedImage;
    try {
      decoded = await this.codec.decode(image);
    } catch (cause) {
      throw new FileStorageError(
        'IMAGE_DECODE_FAILED',
        { declared: image.type, detected },
        { cause },
      );
    }
    try {
      if (decoded.width < 1 || decoded.height < 1) {
        throw new FileStorageError('IMAGE_DECODE_FAILED', { declared: image.type, detected });
      }
      assertPixels(decoded);
      const target = fitWithin(decoded, { width: maxWidth, height: maxHeight });
      let encoded: Blob;
      try {
        encoded = await this.codec.encodeJpeg(decoded, target.width, target.height, quality);
      } catch (cause) {
        throw new FileStorageError('IMAGE_DECODE_FAILED', { detected }, { cause });
      }
      return encoded.type === 'image/jpeg' ? encoded : encoded.slice(0, encoded.size, 'image/jpeg');
    } finally {
      decoded.close();
    }
  }
}

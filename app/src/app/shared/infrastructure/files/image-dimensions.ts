import type { FileMimeType } from '../../kernel/domain/file-ref';

/**
 * Bytes que se leen para buscar el tamaño. En JPEG el marcador SOF va después del EXIF, que puede
 * ocupar hasta 64 kB por segmento; 512 kB cubren las fotos de cámara y móvil habituales.
 */
export const DIMENSIONS_SCAN_BYTES = 512 * 1024;

export interface PixelSize {
  readonly width: number;
  readonly height: number;
}

/**
 * Ancho y alto declarados en la cabecera, **sin decodificar** la imagen. Sirve para rechazar una
 * imagen con demasiados píxeles antes de que `createImageBitmap` reserve gigas de memoria (QA de
 * TV1-034). Devuelve `null` si no lo encuentra; entonces se decide tras decodificar.
 */
export function readImageDimensions(bytes: Uint8Array, mimeType: FileMimeType): PixelSize | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const has = (end: number) => bytes.length >= end;
  switch (mimeType) {
    case 'image/png':
      // Firma (8) + longitud (4) + "IHDR" (4) + ancho (4) + alto (4), big-endian.
      return has(24) ? { width: view.getUint32(16), height: view.getUint32(20) } : null;
    case 'image/jpeg':
      return jpegDimensions(bytes, view);
    case 'image/webp':
      return webpDimensions(bytes, view);
    default:
      return null;
  }
}

/** Recorre los segmentos hasta un SOFn (C0-CF salvo C4 DHT, C8 JPG y CC DAC). */
function jpegDimensions(bytes: Uint8Array, view: DataView): PixelSize | null {
  let offset = 2;
  while (offset + 9 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1]!;
    if (marker === 0xff) {
      offset++;
      continue;
    }
    const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isSof) return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
    // Marcadores sin longitud: TEM y RST0-7.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) return null;
    offset += 2 + view.getUint16(offset + 2);
  }
  return null;
}

function webpDimensions(bytes: Uint8Array, view: DataView): PixelSize | null {
  if (bytes.length < 25) return null;
  const chunk = String.fromCharCode(...bytes.subarray(12, 16));
  if (chunk === 'VP8L') {
    const bits = view.getUint32(21, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (bytes.length < 30) return null;
  if (chunk === 'VP8 ') {
    return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
  }
  if (chunk === 'VP8X') {
    const width = 1 + (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16));
    const height = 1 + (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16));
    return { width, height };
  }
  return null;
}

import { Injectable } from '@angular/core';

/** Imagen ya decodificada, lista para dibujarse en un canvas. `close` libera la memoria. */
export interface DecodedImage {
  readonly width: number;
  readonly height: number;
  readonly source: CanvasImageSource;
  close(): void;
}

/**
 * Costura entre el compresor y las APIs de imagen del navegador. jsdom no tiene canvas, así que los
 * tests unitarios del compresor usan un códec falso con imágenes sintéticas, y la E2E prueba este.
 */
@Injectable({ providedIn: 'root', useFactory: () => new BrowserImageCodec() })
export abstract class ImageCodec {
  /** Lanza si el navegador no puede decodificar la imagen. */
  abstract decode(image: Blob): Promise<DecodedImage>;
  /** Dibuja `image` a `width`×`height` sobre fondo blanco y la codifica a JPEG. */
  abstract encodeJpeg(
    image: DecodedImage,
    width: number,
    height: number,
    quality: number,
  ): Promise<Blob>;
}

/**
 * Códec real: `createImageBitmap` (respeta la orientación EXIF) y `OffscreenCanvas`; si no existen,
 * `<img>` y `<canvas>` del documento, como el legacy. El fondo blanco evita que la transparencia de un
 * PNG salga negra en el JPEG.
 *
 * Si `createImageBitmap` existe y dice que la imagen no se puede decodificar, se falla sin probar con
 * `<img>`: el mismo motor tampoco podría, y Chrome, al fallar un `<img>` con URL `blob:`, hace una
 * petición que la CSP bloquea (`connect-src`, ADR-016), visto en la E2E de TV1-034.
 */
export class BrowserImageCodec extends ImageCodec {
  async decode(image: Blob): Promise<DecodedImage> {
    if (typeof createImageBitmap !== 'function') return decodeWithImageElement(image);
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(image, { imageOrientation: 'from-image' });
    } catch (cause) {
      // Safari < 16 y WebView antiguos no admiten las opciones (TypeError): se prueba sin ellas.
      if (!(cause instanceof TypeError)) throw cause;
      bitmap = await createImageBitmap(image);
    }
    return {
      width: bitmap.width,
      height: bitmap.height,
      source: bitmap,
      close: () => bitmap.close(),
    };
  }

  async encodeJpeg(
    image: DecodedImage,
    width: number,
    height: number,
    quality: number,
  ): Promise<Blob> {
    if (typeof OffscreenCanvas === 'function') {
      try {
        const canvas = new OffscreenCanvas(width, height);
        const context = canvas.getContext('2d');
        if (context) {
          paint(context, image, width, height);
          return await canvas.convertToBlob({ type: 'image/jpeg', quality });
        }
      } catch {
        // WebView sin OffscreenCanvas 2D: se usa el canvas del documento.
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('CANVAS_UNAVAILABLE');
    paint(context, image, width, height);
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('CANVAS_ENCODE_FAILED'))),
        'image/jpeg',
        quality,
      ),
    );
  }
}

function paint(
  context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  image: DecodedImage,
  width: number,
  height: number,
): void {
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(image.source, 0, 0, width, height);
}

/** Decodifica con `<img>` y una URL `blob:` que se revoca en cuanto la imagen carga o falla. */
function decodeWithImageElement(image: Blob): Promise<DecodedImage> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(image);
    const element = new Image();
    element.onload = () => {
      URL.revokeObjectURL(url);
      resolve({
        width: element.naturalWidth,
        height: element.naturalHeight,
        source: element,
        close: () => undefined,
      });
    };
    element.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('IMAGE_DECODE_FAILED'));
    };
    element.src = url;
  });
}

import { Injector } from '@angular/core';
import { CanvasImageCompressor, fitWithin } from './canvas-image-compressor';
import { FileStorageError } from './file-errors';
import { FILE_LIMITS } from './file-limits';
import { ImageCodec, type DecodedImage } from './image-codec';
import { syntheticFile } from './testing/synthetic-files';

/**
 * Imagen sintética: un PNG con la firma y la cabecera IHDR reales (ancho y alto en big-endian en los
 * bytes 16-23), sin píxeles. El códec falso lee de ahí el tamaño, como haría el navegador.
 */
function syntheticPng(width: number, height: number, padding = 0): Blob {
  const bytes = new Uint8Array(33 + padding);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return new Blob([bytes], { type: 'image/png' });
}

/** JPEG sintético con el tamaño en los bytes 4-11 (formato propio del códec falso). */
function syntheticJpeg(width: number, height: number, size = 64): Blob {
  const bytes = new Uint8Array(size);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  const view = new DataView(bytes.buffer);
  view.setUint32(4, width);
  view.setUint32(8, height);
  return new Blob([bytes], { type: 'image/jpeg' });
}

interface EncodeCall {
  readonly width: number;
  readonly height: number;
  readonly quality: number;
}

class FakeCodec extends ImageCodec {
  readonly encoded: EncodeCall[] = [];
  closed = 0;
  failDecode = false;
  failEncode = false;
  /** Tamaño del JPEG que «produce» el canvas. */
  outputBytes = 500;

  async decode(image: Blob): Promise<DecodedImage> {
    if (this.failDecode) throw new Error('decode');
    const view = new DataView(await image.slice(0, 24).arrayBuffer());
    const png = view.getUint8(0) === 0x89;
    return {
      width: view.getUint32(png ? 16 : 4),
      height: view.getUint32(png ? 20 : 8),
      source: {} as CanvasImageSource,
      close: () => this.closed++,
    };
  }

  async encodeJpeg(_: DecodedImage, width: number, height: number, quality: number) {
    if (this.failEncode) throw new Error('encode');
    this.encoded.push({ width, height, quality });
    return syntheticJpeg(width, height, this.outputBytes);
  }
}

function setup() {
  const codec = new FakeCodec();
  const compressor = Injector.create({
    providers: [
      { provide: ImageCodec, useValue: codec },
      { provide: CanvasImageCompressor, useClass: CanvasImageCompressor },
    ],
  }).get(CanvasImageCompressor);
  return { codec, compressor };
}

async function failure(promise: Promise<unknown>): Promise<FileStorageError> {
  const error = await promise.then(
    () => null,
    (cause: unknown) => cause,
  );
  expect(error).toBeInstanceOf(FileStorageError);
  return error as FileStorageError;
}

describe('fitWithin (legacy l. 8190 y 13066)', () => {
  it.each([
    [4000, 3000, 1280, 800, 1067, 800],
    [1920, 1080, 1280, 800, 1280, 720],
    [3000, 4000, 960, 960, 720, 960],
    [960, 960, 960, 960, 960, 960],
    [300, 200, 960, 960, 300, 200],
    [10000, 1, 960, 960, 960, 1],
  ])('%i×%i dentro de %i×%i → %i×%i', (w, h, mw, mh, ew, eh) => {
    expect(fitWithin({ width: w, height: h }, { width: mw, height: mh })).toEqual({
      width: ew,
      height: eh,
    });
  });
});

describe('CanvasImageCompressor (ADR-017, RN-50)', () => {
  it('foto de experiencia: lado mayor a 960 px y JPEG 0,72', async () => {
    const { codec, compressor } = setup();
    const out = await compressor.compress(syntheticPng(3000, 4000), 'photo');
    expect(codec.encoded).toEqual([{ width: 720, height: 960, quality: 0.72 }]);
    expect(out.type).toBe('image/jpeg');
    expect(codec.closed).toBe(1);
  });

  it('portada: dentro de 1280×800 y JPEG 0,8 (formato legacy)', async () => {
    const { codec, compressor } = setup();
    await compressor.compress(syntheticPng(4000, 3000), 'cover');
    expect(codec.encoded).toEqual([{ width: 1067, height: 800, quality: 0.8 }]);
  });

  it('no amplía una imagen pequeña, pero un PNG pequeño se pasa a JPEG', async () => {
    const { codec, compressor } = setup();
    const out = await compressor.compress(syntheticPng(300, 200, 5000), 'photo');
    expect(codec.encoded).toEqual([{ width: 300, height: 200, quality: 0.72 }]);
    expect(out.type).toBe('image/jpeg');
  });

  it('un JPEG que ya cabe se recomprime igual, para quitar el EXIF (GPS) aunque pese más', async () => {
    const { codec, compressor } = setup();
    const original = syntheticJpeg(800, 600, 200);
    codec.outputBytes = 900;
    const out = await compressor.compress(original, 'photo');
    expect(out).not.toBe(original);
    expect(out.size).toBe(900);
    expect(codec.encoded).toEqual([{ width: 800, height: 600, quality: 0.72 }]);
  });

  it('rechaza más de 50 MP por la cabecera, sin decodificar (no tumba la pestaña)', async () => {
    const { codec, compressor } = setup();
    const decode = vi.spyOn(codec, 'decode');
    const error = await failure(compressor.compress(syntheticPng(30000, 30000), 'cover'));
    expect(error.code).toBe('IMAGE_TOO_MANY_PIXELS');
    expect(error.details).toEqual({ pixels: 900_000_000, limitPixels: FILE_LIMITS.imageMaxPixels });
    expect(decode).not.toHaveBeenCalled();
    // 8000×6000 = 48 MP (una foto de móvil grande) sí entra.
    await compressor.compress(syntheticPng(8000, 6000), 'cover');
    expect(codec.encoded).toEqual([{ width: 1067, height: 800, quality: 0.8 }]);
  });

  it('si la cabecera no dice el tamaño, el tope de 50 MP se aplica tras decodificar', async () => {
    const { codec, compressor } = setup();
    const error = await failure(compressor.compress(syntheticJpeg(10000, 6000), 'photo'));
    expect(error.code).toBe('IMAGE_TOO_MANY_PIXELS');
    expect(codec.closed).toBe(1);
  });

  it('acepta 15 MB justos y rechaza un archivo vacío como no admitido', async () => {
    const { compressor } = setup();
    await compressor.compress(syntheticPng(100, 100, FILE_LIMITS.imageInputBytes - 33), 'photo');
    const empty = await failure(compressor.compress(new Blob([], { type: 'image/png' }), 'photo'));
    expect(empty.code).toBe('FILE_MIME_NOT_ALLOWED');
  });

  it('rechaza más de 15 MB sin decodificar (D-27)', async () => {
    const { codec, compressor } = setup();
    const big = syntheticFile('image/jpeg', FILE_LIMITS.imageInputBytes + 1);
    const error = await failure(compressor.compress(big, 'cover'));
    expect(error.code).toBe('FILE_TOO_LARGE');
    expect(codec.encoded).toEqual([]);
  });

  it('rechaza un PDF, un GIF o un texto aunque digan ser imágenes', async () => {
    const { compressor } = setup();
    for (const blob of [
      syntheticFile('application/pdf', 64, 'image/jpeg'),
      new Blob(['GIF89a'], { type: 'image/gif' }),
      new Blob(['<svg/>'], { type: 'image/svg+xml' }),
    ]) {
      expect((await failure(compressor.compress(blob, 'photo'))).code).toBe(
        'FILE_MIME_NOT_ALLOWED',
      );
    }
  });

  it('si el navegador no puede decodificarla, error recuperable IMAGE_DECODE_FAILED', async () => {
    const { codec, compressor } = setup();
    codec.failDecode = true;
    const error = await failure(compressor.compress(syntheticPng(100, 100), 'photo'));
    expect(error.code).toBe('IMAGE_DECODE_FAILED');
    expect(error.recoverable).toBe(true);
  });

  it('si falla el canvas o la imagen no tiene píxeles, IMAGE_DECODE_FAILED y libera la imagen', async () => {
    const { codec, compressor } = setup();
    codec.failEncode = true;
    const encodeFailed = await failure(compressor.compress(syntheticPng(100, 100), 'photo'));
    expect(encodeFailed.code).toBe('IMAGE_DECODE_FAILED');
    codec.failEncode = false;
    const empty = await failure(compressor.compress(syntheticPng(0, 0), 'photo'));
    expect(empty.code).toBe('IMAGE_DECODE_FAILED');
    expect(codec.closed).toBe(2);
  });
});

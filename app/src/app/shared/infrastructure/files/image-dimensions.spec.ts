import { readImageDimensions } from './image-dimensions';

const u8 = (...parts: (number[] | string)[]) =>
  new Uint8Array(
    parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)),
  );
const be16 = (n: number) => [n >> 8, n & 0xff];
const le16 = (n: number) => [n & 0xff, n >> 8];

describe('readImageDimensions (cabecera, sin decodificar)', () => {
  it('PNG: IHDR', () => {
    const png = u8(
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13],
      'IHDR',
      [0, 0, 0x75, 0x30, 0, 0, 0x01, 0x2c],
    );
    expect(readImageDimensions(png, 'image/png')).toEqual({ width: 30000, height: 300 });
  });

  it('JPEG: salta APP1 (EXIF) y lee SOF0; y SOF2 (progresivo)', () => {
    const app1 = [0xff, 0xe1, ...be16(10), ...new Array(8).fill(0)];
    for (const sof of [0xc0, 0xc2]) {
      const jpeg = u8([0xff, 0xd8], app1, [
        0xff,
        sof,
        ...be16(17),
        8,
        ...be16(3000),
        ...be16(4000),
        3,
      ]);
      expect(readImageDimensions(jpeg, 'image/jpeg')).toEqual({ width: 4000, height: 3000 });
    }
  });

  it('JPEG: DHT (C4) no es un SOF y sin SOF antes de SOS devuelve null', () => {
    const jpeg = u8([0xff, 0xd8, 0xff, 0xc4, ...be16(4), 0, 0, 0xff, 0xda, ...be16(4), 0, 0, 0, 0]);
    expect(readImageDimensions(jpeg, 'image/jpeg')).toBeNull();
  });

  it('WebP: VP8, VP8L y VP8X', () => {
    const riff = (chunk: string, body: number[]) =>
      u8('RIFF', [0, 0, 0, 0], 'WEBP', chunk, [0, 0, 0, 0], body);
    const vp8 = riff('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, ...le16(640), ...le16(480)]);
    expect(readImageDimensions(vp8, 'image/webp')).toEqual({ width: 640, height: 480 });
    const bits = (640 - 1) | ((480 - 1) << 14);
    const vp8l = riff('VP8L', [
      0x2f,
      bits & 0xff,
      (bits >> 8) & 0xff,
      (bits >> 16) & 0xff,
      (bits >> 24) & 0xff,
      0,
      0,
      0,
      0,
    ]);
    expect(readImageDimensions(vp8l, 'image/webp')).toEqual({ width: 640, height: 480 });
    const vp8x = riff('VP8X', [0, 0, 0, 0, 0x3f, 0x9c, 0x00, 0x3f, 0x9c, 0x00]);
    expect(readImageDimensions(vp8x, 'image/webp')).toEqual({ width: 40000, height: 40000 });
  });

  it('cabeceras truncadas o PDF devuelven null', () => {
    expect(readImageDimensions(u8([0x89, 0x50]), 'image/png')).toBeNull();
    expect(readImageDimensions(u8([0xff, 0xd8]), 'image/jpeg')).toBeNull();
    expect(readImageDimensions(u8('%PDF-1.7'), 'application/pdf')).toBeNull();
  });
});

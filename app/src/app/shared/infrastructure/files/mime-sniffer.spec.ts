import { sniffBlob, sniffMimeType } from './mime-sniffer';
import { SIGNATURES, syntheticFile } from './testing/synthetic-files';

describe('sniffMimeType (magic bytes, ADR-017)', () => {
  it.each(Object.entries(SIGNATURES))('reconoce %s por su cabecera', (type, signature) => {
    expect(sniffMimeType(new Uint8Array([...signature, 0, 0, 0, 0]))).toBe(type);
  });

  it.each([
    ['GIF', [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]],
    ['HTML', [...'<html>'].map((c) => c.charCodeAt(0))],
    ['SVG', [...'<svg xmlns'].map((c) => c.charCodeAt(0))],
    ['RIFF que no es WebP (WAV)', [...'RIFF\0\0\0\0WAVE'].map((c) => c.charCodeAt(0))],
    ['JPEG truncado', [0xff, 0xd8]],
    ['vacío', []],
  ])('no admite %s', (_, bytes) => {
    expect(sniffMimeType(new Uint8Array(bytes))).toBeNull();
  });

  it('lee la cabecera de un Blob sin fiarse de su type', async () => {
    expect(await sniffBlob(syntheticFile('image/png', 64, 'image/jpeg'))).toBe('image/png');
    expect(await sniffBlob(new Blob(['%PDF-1.4 resto'], { type: 'text/plain' }))).toBe(
      'application/pdf',
    );
  });
});

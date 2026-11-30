import type { ImportWarning } from '../../domain/import-plan';
import { parseNativeSections } from './parse-native-sections';

const U = '33333333-3333-4333-8333-333333333333';
const ref = { fileId: U, mimeType: 'image/jpeg', sizeBytes: 10 };

describe('parseNativeSections · portada de V1 (M2)', () => {
  it('una sección con solo la portada se lee (referencia e imagen)', () => {
    const warnings: ImportWarning[] = [];
    const v1 = parseNativeSections(
      { bookings: null, agenda: null, cover: ref, coverData: 'data:image/jpeg;base64,/9j/' },
      't',
      warnings,
    );
    expect(v1).toEqual({
      bookings: null,
      agenda: null,
      cover: ref,
      coverData: 'data:image/jpeg;base64,/9j/',
    });
    expect(warnings).toEqual([]);
  });

  it('un v6 anterior a S06 (sin portada) se lee igual que antes', () => {
    expect(parseNativeSections({ bookings: null, agenda: null }, 't', [])).toBeUndefined();
  });

  it('una portada con forma inválida se omite con aviso', () => {
    const warnings: ImportWarning[] = [];
    expect(parseNativeSections({ cover: { fileId: 3 } }, 't', warnings)).toBeUndefined();
    expect(warnings.map((w) => w.code)).toEqual(['INVALID_RECORD_SKIPPED']);
  });
});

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

  it('lee la sección v1.finance con pagos, recibos, tasas, fondo y marca de migración', () => {
    const warnings: ImportWarning[] = [];
    const v1 = parseNativeSections(
      {
        bookings: null,
        agenda: null,
        finance: {
          schema: 1,
          payments: [
            {
              id: U,
              legacyId: null,
              receipt: ref,
              receiptData: 'data:application/pdf;base64,JVBERi0=',
              createdAt: '2026-12-01T10:00:00.000Z',
              updatedAt: '2026-12-01T10:00:00.000Z',
              data: { amount: { amountMinor: 1000, currency: 'EUR' } },
            },
          ],
          exchangeRates: {
            createdAt: '2026-12-01T10:00:00.000Z',
            updatedAt: '2026-12-01T10:00:00.000Z',
            data: { rates: { USD: '120/100', COP: '5000/1' } },
          },
          commonFund: {
            createdAt: '2026-12-01T10:00:00.000Z',
            updatedAt: '2026-12-01T10:00:00.000Z',
            data: { closed: false, contributions: [] },
          },
          paymentsMigration: {
            id: 'm1',
            appliedAt: '2026-12-01T10:00:00.000Z',
            checksum: 'fnv1a64:1234',
            counts: { payments: 1 },
            idMap: { [U]: 'pay_1' },
          },
        },
      },
      't',
      warnings,
    );
    expect(v1?.finance?.payments).toHaveLength(1);
    expect(v1?.finance?.payments[0]?.receiptData).toBe('data:application/pdf;base64,JVBERi0=');
    expect(v1?.finance?.exchangeRates).not.toBeNull();
    expect(v1?.finance?.commonFund).not.toBeNull();
    expect(v1?.finance?.paymentsMigration?.id).toBe('m1');
    expect(warnings).toEqual([]);
  });
});

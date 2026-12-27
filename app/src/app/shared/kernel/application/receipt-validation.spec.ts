import {
  RECEIPT_ACCEPT,
  RECEIPT_MAX_BYTES,
  receiptNameFor,
  cleanReceiptName,
  sniffReceiptMime,
} from './receipt-validation';

describe('receipt-validation', () => {
  it('detecta JPEG, PNG, WebP y PDF por magic bytes aunque el MIME declarado esté vacío', async () => {
    expect(await sniffReceiptMime(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])]))).toBe(
      'image/jpeg',
    );
    expect(
      await sniffReceiptMime(
        new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])]),
      ),
    ).toBe('image/png');
    expect(
      await sniffReceiptMime(
        new Blob([
          new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]),
        ]),
      ),
    ).toBe('image/webp');
    expect(await sniffReceiptMime(new Blob([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])]))).toBe(
      'application/pdf',
    );
  });

  it('devuelve null para archivos vacíos o con cabecera desconocida', async () => {
    expect(await sniffReceiptMime(new Blob([]))).toBeNull();
    expect(await sniffReceiptMime(new Blob(['texto plano'], { type: 'image/png' }))).toBeNull();
  });

  it('mantiene el límite de 5 MB, el accept esperado y recorta nombres largos', () => {
    expect(RECEIPT_MAX_BYTES).toBe(5 * 1024 * 1024);
    expect(RECEIPT_ACCEPT).toContain('application/pdf');
    expect(cleanReceiptName(`  ${'a'.repeat(250)}  `).length).toBe(200);
  });

  it('el nombre sigue a la imagen cuando se vuelve a guardar en JPEG (TV2-027)', () => {
    const jpeg = (name: string) => receiptNameFor(name, 'image/jpeg');
    expect([jpeg('cena.png'), jpeg('cena.JPG'), jpeg('cena'), jpeg('')]).toEqual([
      'cena.jpg',
      'cena.JPG',
      'cena.jpg',
      '',
    ]);
    expect(receiptNameFor('factura.pdf', 'application/pdf')).toBe('factura.pdf');
  });
});

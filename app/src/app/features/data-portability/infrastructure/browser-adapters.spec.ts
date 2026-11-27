import { LEGACY_KEYS } from '../application/legacy-storage-reader';
import { inspectDataUrl, sniffMime, base64DecodedLength } from '../domain/import-limits';
import { remapMetaKey, uuidFromDigest } from '../domain/id-remap';
import { isUuid } from '@/shared/kernel/domain/id';
import { WebCryptoHasher } from './crypto/web-crypto-hasher';
import { BrowserLegacyStorageEraser } from './legacy-storage/browser-legacy-storage-eraser';
import { BrowserLegacyStorageReader } from './legacy-storage/browser-legacy-storage-reader';

describe('BrowserLegacyStorageReader', () => {
  it('solo llama a getItem: nunca escribe ni borra claves legacy (ADR-005, D-26)', async () => {
    const store: Record<string, string> = { [LEGACY_KEYS.themeV1]: 'daylight' };
    const storage = {
      getItem: vi.fn((k: string) => store[k] ?? null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    };
    const snapshot = await new BrowserLegacyStorageReader(storage).read();
    expect(snapshot[LEGACY_KEYS.themeV1]).toBe('daylight');
    expect(snapshot[LEGACY_KEYS.multitripV4]).toBeNull();
    expect(storage.getItem).toHaveBeenCalledTimes(5);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.removeItem).not.toHaveBeenCalled();
    expect(storage.clear).not.toHaveBeenCalled();
  });

  it('almacenamiento bloqueado o ausente: todas las claves como ausentes', async () => {
    const blocked = {
      getItem: () => {
        throw new Error('SecurityError');
      },
    };
    const a = await new BrowserLegacyStorageReader(blocked).read();
    const b = await new BrowserLegacyStorageReader(null).read();
    expect(Object.values(a).every((v) => v === null)).toBe(true);
    expect(Object.values(b).every((v) => v === null)).toBe(true);
  });
});

describe('BrowserLegacyStorageEraser (D-37)', () => {
  it('borra solo v4, v3 y v2; deja intactos tema, perfil y cualquier otra clave', async () => {
    const store: Record<string, string> = {
      [LEGACY_KEYS.multitripV4]: '{"trips":[]}',
      [LEGACY_KEYS.savedMapV3]: '{"pinnedCities":[]}',
      [LEGACY_KEYS.savedMapV2]: '{"pinnedCities":[]}',
      [LEGACY_KEYS.profileV1]: '{"id":"vjr_1","name":"Ana"}',
      [LEGACY_KEYS.themeV1]: 'obsidian',
      otra_clave: 'valor',
    };
    const storage = {
      getItem: vi.fn((k: string) => store[k] ?? null),
      removeItem: vi.fn((k: string) => {
        delete store[k];
      }),
      setItem: vi.fn(),
      clear: vi.fn(),
    };

    const removed = await new BrowserLegacyStorageEraser(storage).eraseTripKeys();
    expect(removed).toEqual([
      LEGACY_KEYS.multitripV4,
      LEGACY_KEYS.savedMapV3,
      LEGACY_KEYS.savedMapV2,
    ]);
    expect(store).toEqual({
      [LEGACY_KEYS.profileV1]: '{"id":"vjr_1","name":"Ana"}',
      [LEGACY_KEYS.themeV1]: 'obsidian',
      otra_clave: 'valor',
    });
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.clear).not.toHaveBeenCalled();
    expect(await new BrowserLegacyStorageEraser(null).eraseTripKeys()).toEqual([]);
  });
});

describe('WebCryptoHasher', () => {
  it('SHA-256 de vectores conocidos (UTF-8)', async () => {
    const h = new WebCryptoHasher();
    expect(await h.sha256('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(await h.sha256('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });
});

describe('Límites de adjuntos (D-27)', () => {
  const PNG_1PX =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  it('acepta imágenes reales y PDF como recibo, no como imagen', () => {
    const png = inspectDataUrl(PNG_1PX, 'image');
    expect(png.ok && png.value.mime).toBe('image/png');
    expect(png.ok && png.value.bytes).toBeGreaterThan(60);
    const pdf = 'data:application/pdf;base64,JVBERi0xLjQK';
    expect(inspectDataUrl(pdf, 'receipt').ok).toBe(true);
    expect(inspectDataUrl(pdf, 'image')).toEqual({
      ok: false,
      error: 'ATTACHMENT_MIME_NOT_ALLOWED',
    });
  });
  it('rechaza MIME falsos, SVG y data URL mal formadas', () => {
    expect(inspectDataUrl('data:image/jpeg;base64,iVBORw0KGgo=', 'image')).toEqual({
      ok: false,
      error: 'ATTACHMENT_MIME_MISMATCH',
    });
    expect(inspectDataUrl('data:image/svg+xml;base64,PHN2Zz4=', 'image').ok).toBe(false);
    expect(inspectDataUrl('https://example.com/a.png', 'image')).toEqual({
      ok: false,
      error: 'ATTACHMENT_NOT_DATA_URL',
    });
  });
  it('rechaza imágenes de más de 15 MB y recibos de más de 5 MB', () => {
    const big = (mb: number) => '/9j/' + 'A'.repeat(Math.ceil((mb * 1024 * 1024 * 4) / 3));
    expect(inspectDataUrl(`data:image/jpeg;base64,${big(16)}`, 'image')).toEqual({
      ok: false,
      error: 'ATTACHMENT_TOO_LARGE',
    });
    expect(inspectDataUrl(`data:image/jpeg;base64,${big(6)}`, 'receipt')).toEqual({
      ok: false,
      error: 'ATTACHMENT_TOO_LARGE',
    });
    expect(inspectDataUrl(`data:image/jpeg;base64,${big(6)}`, 'image').ok).toBe(true);
  });
  it('magic bytes y longitud decodificada', () => {
    expect(sniffMime(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffMime(new TextEncoder().encode('RIFF....WEBPVP8 '))).toBe('image/webp');
    expect(sniffMime(new TextEncoder().encode('<svg'))).toBeNull();
    expect(base64DecodedLength('YWJj')).toBe(3);
    expect(base64DecodedLength('YWI=')).toBe(2);
  });
});

describe('Remapeo de identificadores', () => {
  it('uuidFromDigest da un UUID v8 válido y estable', () => {
    const hex = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
    const id = uuidFromDigest(hex);
    expect(isUuid(id)).toBe(true);
    expect(id[14]).toBe('8');
    expect(uuidFromDigest(hex)).toBe(id);
  });
  it('reescribe las claves de agenda.meta, incluido hotel_<stop>_<n> con ids que llevan «_»', () => {
    const r = {
      stop: (s: string) => (s === 'stop_1_a' ? 'S' : null),
      item: (i: string) => (i === 'bki_1' ? 'I' : null),
      entry: (e: string) => (e === 'ag_1' ? 'E' : null),
    };
    expect(remapMetaKey('leg_stop_1_a', r)).toBe('leg_S');
    expect(remapMetaKey('hotel_stop_1_a_2', r)).toBe('hotel_S_2');
    expect(remapMetaKey('bk_bki_1', r)).toBe('bk_I');
    expect(remapMetaKey('ent_ag_1', r)).toBe('ent_E');
    expect(remapMetaKey('leg_stop_x', r)).toBeNull();
    expect(remapMetaKey('otra', r)).toBeNull();
  });
});

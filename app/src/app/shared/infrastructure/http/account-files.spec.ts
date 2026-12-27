import type { ImageProfile } from '@/shared/kernel/application/image-compressor';
import type { FileId, TripId } from '@/shared/kernel/domain/ids';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import type { AccountApi } from './account-api';
import { AccountFiles } from './account-files';
import { ApiError } from './api-error';

const T = 't' as TripId;
const F = 'f' as FileId;
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const bytes = (...parts: (number[] | string)[]) =>
  new Blob(parts.map((p) => (typeof p === 'string' ? p : new Uint8Array(p))));
const jpeg = (extra = '') => bytes(JPEG, 'xxxxxxxxxxxx', extra);
// El `Response` de las pruebas no entiende el `Blob` de jsdom.
const JPEG_BYTES = new Uint8Array([...JPEG, ...Array(12).fill(1)]);
const pdf = () => bytes('%PDF-1.7 contenido');

function setup() {
  const calls: { path: string; body?: Record<string, unknown> }[] = [];
  const transfers: { url: string; init: RequestInit }[] = [];
  const profiles: ImageProfile[] = [];
  const state = {
    account: 'yo' as string | null,
    copying: false,
    answer: (path: string): unknown => {
      if (path.endsWith('/uploads'))
        return { url: 'https://almacen/put', headers: { 'Content-Type': 'image/jpeg' } };
      if (path.endsWith('/verify')) return { mimeType: 'image/jpeg', sizeBytes: 3 };
      return { url: 'https://almacen/get' };
    },
    transfer: (): Response => new Response(JPEG_BYTES),
    compressed: (profile: ImageProfile): Blob => new Blob([profile], { type: 'image/jpeg' }),
  };
  const api = {
    copying: () => state.copying,
    exchange: async (_: string, path: string, options: { body?: Record<string, unknown> }) => {
      calls.push({ path, body: options.body });
      return state.answer(path);
    },
  } as unknown as AccountApi;
  const files = new AccountFiles(
    api,
    { account: () => state.account } as never,
    new SequentialIdGenerator(),
    {
      compress: async (_: Blob, profile: ImageProfile) => {
        profiles.push(profile);
        return state.compressed(profile);
      },
    } as never,
    async (url, init = {}) => {
      transfers.push({ url: String(url), init });
      return state.transfer();
    },
  );
  const announced = () => calls.filter((c) => c.path.endsWith('/uploads')).map((c) => c.body!);
  return { files, state, calls, transfers, profiles, announced };
}

describe('AccountFiles: lo que sale del dispositivo (D-157)', () => {
  it('un PDF va tal cual y una imagen de recibo se vuelve a guardar', async () => {
    const { files, profiles } = setup();
    const original = pdf();
    const clean = await files.clean('booking-receipt', original);
    expect([clean.type, clean.size, profiles]).toEqual(['application/pdf', original.size, []]);
    await files.clean('payment-receipt', jpeg());
    expect(profiles).toEqual(['receipt']);
  });

  it('una portada ya preparada no se toca, salvo que lleve EXIF o XMP', async () => {
    const { files, profiles } = setup();
    expect((await files.clean('cover', jpeg())).size).toBe(jpeg().size);
    expect(profiles).toEqual([]);
    await files.clean('cover', jpeg('Exif\0\0'));
    await files.clean('experience-photo', jpeg('http://ns.adobe.com/xap/1.0/'));
    expect(profiles).toEqual(['cover', 'photo']);
  });

  it('un recibo que sigue pasando de 5 MB se reduce', async () => {
    const { files, state, profiles } = setup();
    const big = new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/jpeg' });
    state.compressed = (profile) => (profile === 'receipt' ? big : jpeg());
    expect((await files.clean('booking-receipt', jpeg())).size).toBe(jpeg().size);
    expect(profiles).toEqual(['receipt', 'receiptSmall']);
  });

  it('si no se puede limpiar, el original no se envía', async () => {
    const { files, state, calls, transfers } = setup();
    state.compressed = () => {
      throw Object.assign(new Error(), { code: 'IMAGE_DECODE_FAILED' });
    };
    await files.upload(T, 'booking-receipt', jpeg()).catch(() => undefined);
    expect([calls, transfers]).toEqual([[], []]);
  });
});

describe('AccountFiles: enviar (TV2-027)', () => {
  it('anuncia los bytes que envía, sin cookies y solo con las cabeceras firmadas', async () => {
    const { files, transfers, announced } = setup();
    const result = await files.upload(T, 'booking-receipt', jpeg());
    expect(result.ok).toBe(true);
    const [{ url, init }] = transfers;
    expect(announced()[0]).toMatchObject({
      purpose: 'booking-receipt',
      mimeType: 'image/jpeg',
      sizeBytes: (init.body as Blob).size,
    });
    expect(url).toBe('https://almacen/put');
    expect(init).toMatchObject({
      method: 'PUT',
      credentials: 'omit',
      cache: 'no-store',
      headers: { 'Content-Type': 'image/jpeg' },
    });
  });

  it('repetir tras un corte usa el mismo id, y ya enviado no se envía otra vez', async () => {
    const { files, state, transfers, announced } = setup();
    const receipt = jpeg();
    state.transfer = () => {
      throw new TypeError('sin red');
    };
    expect(await files.upload(T, 'booking-receipt', receipt)).toMatchObject({
      ok: false,
      error: { code: 'ACCOUNT_FILE_NOT_SENT' },
    });
    state.transfer = () => new Response(null);
    const second = await files.upload(T, 'booking-receipt', receipt);
    const third = await files.upload(T, 'booking-receipt', receipt);
    expect(third).toEqual(second);
    expect(new Set(announced().map((b) => b['fileId'])).size).toBe(1);
    expect(transfers).toHaveLength(2);
  });

  it('un rechazo no se repite con el mismo id', async () => {
    const { files, state, announced } = setup();
    const receipt = jpeg();
    const { answer } = state;
    state.answer = (path) => {
      if (path.endsWith('/verify')) throw new ApiError('FILE_NOT_ALLOWED', 422);
      return answer(path);
    };
    expect(await files.upload(T, 'booking-receipt', receipt)).toMatchObject({
      ok: false,
      error: { code: 'ACCOUNT_FILE_REJECTED' },
    });
    await files.upload(T, 'booking-receipt', receipt);
    expect(new Set(announced().map((b) => b['fileId'])).size).toBe(2);
  });

  it('si el archivo ya había llegado, solo lo comprueba', async () => {
    const { files, state, transfers } = setup();
    const { answer } = state;
    state.answer = (path) => {
      if (path.endsWith('/uploads')) throw new ApiError('ID_ALREADY_EXISTS', 409);
      return answer(path);
    };
    expect(await files.send(T, 'cover', F, jpeg())).toMatchObject({ fileId: F });
    expect(transfers).toEqual([]);
  });

  it('sin espacio lo dice', async () => {
    const { files, state } = setup();
    state.answer = () => {
      throw new ApiError('COLLECTION_LIMIT_REACHED', 409);
    };
    expect(await files.upload(T, 'cover', jpeg())).toMatchObject({
      ok: false,
      error: { code: 'ACCOUNT_SPACE_FULL' },
    });
  });
});

describe('AccountFiles: leer (TV2-027)', () => {
  it('dos lecturas a la vez son una descarga, y la siguiente sale de la memoria', async () => {
    const { files, transfers } = setup();
    await Promise.all([files.read(T, F), files.read(T, F)]);
    expect((await files.read(T, F))?.type).toBe('image/jpeg');
    expect(transfers).toHaveLength(1);
  });

  it('otra cuenta no ve lo que se había descargado', async () => {
    const { files, state, transfers } = setup();
    await files.read(T, F);
    state.account = 'otra';
    await files.read(T, F);
    expect(transfers).toHaveLength(2);
  });

  it('un fallo no se recuerda, y viendo la copia no se pide nada', async () => {
    const { files, state, calls } = setup();
    state.transfer = () => new Response(null, { status: 403 });
    expect(await files.read(T, F)).toBeNull();
    state.transfer = () => new Response(JPEG_BYTES);
    expect(await files.read(T, F)).not.toBeNull();
    const before = calls.length;
    state.copying = true;
    expect(await files.read(T, 'otro' as FileId)).toBeNull();
    expect(calls).toHaveLength(before);
  });

  it('no descarga más de cuatro a la vez', async () => {
    const { files, state } = setup();
    let running = 0;
    let most = 0;
    const { answer } = state;
    state.answer = async (path) => {
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve));
      running--;
      return answer(path);
    };
    const ids = Array.from({ length: 10 }, (_, i) => `f${i}` as FileId);
    const read = await Promise.all(ids.map((id) => files.read(T, id)));
    expect(read.every(Boolean)).toBe(true);
    expect(most).toBe(4);
  });
});

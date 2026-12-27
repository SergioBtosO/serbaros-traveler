import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { MemoryUploadedTrips } from '@/shared/kernel/testing/memory-uploaded-trips';
import {
  attachmentKey,
  type AccountSlot,
  type AttachmentPurpose,
  type UploadAttachment,
} from '../domain/upload-attachments';
import { SendAttachments } from './send-attachments.use-case';
import { AttachmentGateway } from './upload-ports';

const T = 't' as TripId;
const attachment = (purpose: AttachmentPurpose, owner: string): UploadAttachment => ({
  purpose,
  owner,
  fileId: `local-${owner}`,
  name: `${owner}.pdf`,
});
const COVER = attachment('cover', 't');
const HOTEL = attachment('booking-receipt', 'hotel');
const PAYMENT = attachment('payment-receipt', 'pago');
const blob = (size: number) => new Blob([new Uint8Array(size)], { type: 'image/jpeg' });
const pending = (sizeBytes: number): AccountSlot => ({
  kind: 'pending',
  version: 3,
  fileId: 'anunciado',
  mimeType: 'image/jpeg',
  sizeBytes,
});
const empty: AccountSlot = { kind: 'empty', version: 3 };

class Gateway extends AttachmentGateway {
  readonly has = new Map<string, AccountSlot>();
  readonly done: string[] = [];
  answer: () => Result<void, DomainError> = () => ok(undefined);
  clean = async (_: AttachmentPurpose, original: Blob) => original;
  slots = async (_: TripId, all: readonly UploadAttachment[]) =>
    all.map((a) => this.has.get(attachmentKey(a)) ?? empty);
  send = async (_: TripId, a: UploadAttachment, fileId: string) => {
    this.done.push(`send ${a.owner} ${fileId}`);
    return this.answer();
  };
  attach = async (_: TripId, a: UploadAttachment, version: number | null) => {
    this.done.push(`attach ${a.owner} v${version}`);
    return this.answer();
  };
  finished = vi.fn();
}

async function setup(attachments: UploadAttachment[], slots: [UploadAttachment, AccountSlot][]) {
  const gateway = new Gateway();
  for (const [a, slot] of slots) gateway.has.set(attachmentKey(a), slot);
  const uploads = new MemoryUploadedTrips();
  await uploads.note(T, 'uploaded');
  const file = vi.fn(async (): Promise<Blob | null> => blob(10));
  const source = { read: async () => ({ attachments }) as never, file };
  const useCase = new SendAttachments(source, gateway, uploads);
  const execute = (prepared = new Map<string, Blob>()) =>
    useCase.execute(T, prepared, () => undefined);
  return { gateway, uploads, file, useCase, execute };
}

describe('SendAttachments (TV2-027)', () => {
  it('manda los anunciados con su id, los de pagos primero, y no toca los que ya están', async () => {
    const { execute, gateway } = await setup(
      [COVER, HOTEL, PAYMENT],
      [
        [COVER, { kind: 'ready' }],
        [HOTEL, pending(10)],
        [PAYMENT, pending(10)],
      ],
    );
    expect(await execute()).toMatchObject({ sent: 2, failed: 0, payments: 0 });
    expect(gateway.done).toEqual(['send pago anunciado', 'send hotel anunciado']);
    expect(gateway.finished).toHaveBeenCalledWith(T);
  });

  it('usa los bytes ya preparados en vez de prepararlos otra vez', async () => {
    const { execute, file } = await setup([HOTEL], [[HOTEL, pending(7)]]);
    const report = await execute(new Map([[attachmentKey(HOTEL), blob(7)]]));
    expect(report.sent).toBe(1);
    expect(file).not.toHaveBeenCalled();
  });

  it('si al prepararlo otra vez cambia, pone otro archivo; el de un pago se queda aquí', async () => {
    const { execute, gateway } = await setup(
      [HOTEL, PAYMENT],
      [
        [HOTEL, pending(99)],
        [PAYMENT, pending(99)],
      ],
    );
    expect(await execute()).toMatchObject({ sent: 1, payments: 1, failed: 0 });
    expect(gateway.done).toEqual(['attach hotel v3']);
  });

  it('en un viaje ya subido añade los que faltan, menos los de pagos', async () => {
    const { execute, useCase, gateway } = await setup([COVER, HOTEL, PAYMENT], []);
    expect(await useCase.review(T)).toEqual({ missing: 2, payments: 1 });
    expect(await execute()).toMatchObject({ sent: 2, payments: 1 });
    expect(gateway.done).toEqual(['attach t v3', 'attach hotel v3']);
  });

  it('lo que ya no está en la cuenta no se envía, y un archivo perdido se cuenta', async () => {
    const { execute, gateway, file } = await setup([COVER, HOTEL], [[COVER, { kind: 'gone' }]]);
    file.mockResolvedValue(null);
    expect(await execute()).toMatchObject({ sent: 0, failed: 0, unreadable: 1 });
    expect(gateway.done).toEqual([]);
  });

  it('se para con lo que también haría fallar al siguiente, y sigue con lo demás', async () => {
    const { execute, gateway } = await setup([COVER, HOTEL], []);
    const error = domainError('ACCOUNT_FILE_REJECTED', '');
    gateway.answer = () => err(error);
    expect(await execute()).toMatchObject({ failed: 2, error });
    expect(gateway.done).toHaveLength(2);
    gateway.done.length = 0;
    gateway.answer = () => err(domainError('ACCOUNT_SPACE_FULL', ''));
    expect(await execute()).toMatchObject({ failed: 2 });
    expect(gateway.done).toHaveLength(1);
  });

  it('un viaje que no se subió desde aquí no se mira', async () => {
    const { useCase, uploads } = await setup([COVER], []);
    uploads.known.delete(T);
    expect(await useCase.review(T)).toBeNull();
  });
});

import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { domainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { MemoryUploadedTrips } from '@/shared/kernel/testing/memory-uploaded-trips';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import type { UploadAttachment } from '../domain/upload-attachments';
import type { UploadBundle } from '../domain/upload-bundle';
import {
  UploadGateway,
  type AttachmentGateway,
  type PreparedUpload,
  type SendResult,
  type UploadSnapshot,
} from './upload-ports';
import { checkSnapshot, ReviewUpload, UploadTrip } from './upload-trip.use-cases';

const id = 't' as TripId;
class Accounts extends AccountTrips {
  ids = new Set<string>();
  signedIn = () => true;
  has = (trip: string) => this.ids.has(trip);
  listed = (ids: readonly string[]) => ids.forEach((trip) => this.ids.add(trip));
  failed = () => undefined;
}
class Gateway extends UploadGateway {
  sent: PreparedUpload[] = [];
  results: SendResult[] = [];
  found: 'uploaded' | 'missing' | 'unknown' = 'missing';
  linked = true;
  keys = 0;
  prepare = async (snapshot: object) => ({
    key: `k${++this.keys}`,
    text: JSON.stringify(snapshot),
    digest: '',
  });
  send = async (upload: PreparedUpload) => {
    this.sent.push(upload);
    return this.results.shift()!;
  };
  find = async () => this.found;
  hasSimilar = async () => false;
  linkMe = vi.fn(async () => this.linked);
}
const stored: SendResult = { kind: 'stored', alreadyInAccount: false, notices: [] };

function setup(...results: SendResult[]) {
  const bundle = {
    trip: {
      id,
      coverFileId: null,
      definition: { title: 'Lisboa', startDate: null, endDate: null },
      members: [{ id: 'ana', name: 'Ana', status: 'confirmed', itinerary: { returnTo: '' } }],
      origins: [],
      groups: [],
    },
    personalData: [{ memberId: 'ana', data: { phone: '600' } }],
    plan: { routes: [], paintedCountries: [] },
    bookingGate: { checklist: [] },
    bookingItems: [],
    agendaEntries: [],
    experiences: [],
    payments: [],
    files: [],
    commonFund: null,
  } satisfies UploadBundle;
  const snapshot: { value: UploadSnapshot | null } = {
    value: { bundle, netBalances: [], unreadable: 0, attachments: [], myMemberId: 'ana' },
  };
  const file = vi.fn<(attachment: UploadAttachment) => Promise<Blob | null>>(async () => null);
  const source = { read: async () => snapshot.value, file };
  const gateway = new Gateway();
  gateway.results = results;
  const uploads = new MemoryUploadedTrips();
  const accounts = new Accounts();
  const upload = new UploadTrip(
    source,
    gateway,
    uploads,
    accounts,
    {} as AttachmentGateway,
    new SequentialIdGenerator(),
  );
  const review = new ReviewUpload(source, gateway, uploads, accounts);
  const send = (memberId: string | null = 'ana', attachments = true) =>
    upload.execute({
      tripId: id,
      choices: { personalData: false, codes: true, attachments },
      memberId,
    });
  return { file, snapshot, gateway, uploads, accounts, upload, review, send };
}

describe('Subir un viaje (TV2-023)', () => {
  it('lo sube, deja el original en solo lectura y dice quién es', async () => {
    const { send, uploads, accounts, gateway } = setup(stored);
    expect(await send()).toMatchObject({ kind: 'done', linkFailed: false });
    expect([uploads.state(id), accounts.has(id)]).toEqual(['uploaded', true]);
    expect(gateway.linkMe).toHaveBeenCalledWith(id, 'ana');
    expect(gateway.sent[0].text).not.toContain('600');
  });

  it('si no se puede vincular la ficha, el viaje queda subido igualmente', async () => {
    const { send, uploads, gateway } = setup(stored);
    gateway.linked = false;
    expect(await send()).toMatchObject({ kind: 'done', linkFailed: true });
    expect(uploads.state(id)).toBe('uploaded');
  });

  it('sin respuesta, repetir manda exactamente lo mismo aunque el viaje haya cambiado', async () => {
    const { send, uploads, gateway, snapshot } = setup({ kind: 'unknown' }, stored);
    expect(await send()).toEqual({ kind: 'unknown' });
    expect(uploads.state(id)).toBe('sending');
    snapshot.value = null;
    expect(await send()).toMatchObject({ kind: 'done' });
    expect(gateway.sent[1]).toBe(gateway.sent[0]);
  });

  it('si la cuenta lo rechaza no queda nada marcado, y el siguiente envío lleva otra clave', async () => {
    const error = domainError('X', '');
    const { send, uploads, gateway } = setup({ kind: 'rejected', error }, { kind: 'taken' });
    expect(await send()).toEqual({ kind: 'rejected', error });
    expect(await send()).toEqual({ kind: 'taken' });
    expect(uploads.state(id)).toBeNull();
    expect(gateway.sent.map((s) => s.key)).toEqual(['k1', 'k2']);
  });

  it('sin respuesta y luego un rechazo que no la aclara, sigue sin saberse', async () => {
    const error = domainError('X', '');
    const early: SendResult = { kind: 'rejected', error, unprocessed: true };
    const { send, uploads, gateway } = setup({ kind: 'unknown' }, early, stored);
    await send();
    expect(await send()).toEqual({ kind: 'unknown' });
    expect(uploads.state(id)).toBe('sending');
    expect(await send()).toMatchObject({ kind: 'done' });
    expect(new Set(gateway.sent.map((s) => s.key)).size).toBe(1);
  });

  it('ese mismo rechazo a la primera sí dice que no se ha guardado', async () => {
    const error = domainError('X', '');
    const { send, uploads } = setup({ kind: 'rejected', error, unprocessed: true });
    expect(await send()).toMatchObject({ kind: 'rejected' });
    expect(uploads.state(id)).toBeNull();
  });

  it('si lo subió otra persona, el original de aquí sigue siendo editable', async () => {
    const already: SendResult = { kind: 'stored', alreadyInAccount: true, notices: [] };
    const { send, uploads, gateway } = setup(already);
    expect(await send()).toMatchObject({ kind: 'done', alreadyInAccount: true });
    expect(uploads.state(id)).toBeNull();
    expect(gateway.linkMe).not.toHaveBeenCalled();
  });

  it('anuncia los adjuntos con otro id, y los que ya no se leen no se citan (TV2-027)', async () => {
    const cover: UploadAttachment = { purpose: 'cover', owner: id, fileId: 'local', name: '' };
    const lost: UploadAttachment = {
      purpose: 'booking-receipt',
      owner: 'hotel',
      fileId: 'perdido',
      name: 'recibo.pdf',
    };
    const { send, snapshot, file, gateway } = setup(stored, stored);
    snapshot.value = { ...snapshot.value!, attachments: [cover, lost] };
    const image = new Blob(['abc'], { type: 'image/jpeg' });
    file.mockImplementation(async (a) => (a === cover ? image : null));
    const outcome = await send();
    if (outcome.kind !== 'done') throw new Error(outcome.kind);
    const { bundle } = JSON.parse(gateway.sent[0].text) as { bundle: UploadBundle };
    const [only] = bundle.files;
    expect(bundle.files).toHaveLength(1);
    expect(only).toMatchObject({ purpose: 'cover', mimeType: 'image/jpeg', sizeBytes: 3 });
    expect(bundle.trip.coverFileId).toBe(only.fileId);
    expect(only.fileId).not.toBe('local');
    expect(outcome.mine).toBe(true);
    expect(outcome.files.get(`cover ${id}`)).toBe(image);
  });

  it('sin marcarlos, no se leen ni se citan', async () => {
    const { send, snapshot, file, gateway } = setup(stored);
    const cover: UploadAttachment = { purpose: 'cover', owner: id, fileId: 'local', name: '' };
    snapshot.value = { ...snapshot.value!, attachments: [cover] };
    await send('ana', false);
    expect(file).not.toHaveBeenCalled();
    expect(JSON.parse(gateway.sent[0].text).bundle.files).toEqual([]);
  });

  it('no envía un viaje con algo ilegible o que haya cambiado a peor', async () => {
    const { send, review, gateway, snapshot } = setup();
    snapshot.value = { ...snapshot.value!, unreadable: 1 };
    const result = await review.execute(id);
    if (result.kind !== 'ready') throw new Error(result.kind);
    const choices = { personalData: false, codes: true, attachments: true };
    expect(checkSnapshot(result.review.snapshot, choices).problems).toHaveLength(1);
    expect(await send()).toEqual({ kind: 'changed' });
    expect(gateway.sent).toEqual([]);
  });
});

describe('Revisar lo que se sube (TV2-023)', () => {
  it('un dato demasiado largo solo impide subir si está marcado', async () => {
    const { snapshot, send } = setup(stored);
    const { bundle } = snapshot.value!;
    const personalData = [{ memberId: 'ana', data: { document: 'x'.repeat(201) } }];
    snapshot.value = { ...snapshot.value!, bundle: { ...bundle, personalData } };
    const problems = (chosen: boolean) =>
      checkSnapshot(snapshot.value!, { personalData: chosen, codes: true, attachments: true })
        .problems;
    expect([problems(true).length, problems(false).length]).toEqual([1, 0]);
    expect((await send()).kind).toBe('done');
  });
});

describe('Revisar una subida (TV2-023)', () => {
  it('resuelve antes un envío que se quedó sin respuesta', async () => {
    const { review, uploads, gateway, accounts } = setup();
    await uploads.note(id, 'sending');
    gateway.found = 'unknown';
    expect(await review.execute(id)).toEqual({ kind: 'unknown' });
    expect(uploads.state(id)).toBe('sending');
    gateway.found = 'missing';
    expect((await review.execute(id)).kind).toBe('ready');
    expect(uploads.state(id)).toBeNull();
    await uploads.note(id, 'sending');
    gateway.found = 'uploaded';
    expect(await review.execute(id)).toEqual({ kind: 'in-account' });
    expect([uploads.state(id), accounts.has(id)]).toEqual(['uploaded', true]);
  });

  it('avisa si ya se subió y ya no está en la cuenta', async () => {
    const { review, uploads } = setup();
    await uploads.note(id, 'uploaded');
    expect(await review.execute(id)).toMatchObject({ kind: 'ready', review: { again: true } });
  });
});

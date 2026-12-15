import { consumedParts, joinConsumed, splitConsumed } from './consumed-legacy';
import {
  countNative,
  nativeIds,
  remapUuids,
  stripNative,
  type NativeSections,
} from './native-sections';
import type { PortableAgenda, PortableBooking } from './portable-trip';

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';

const booking: PortableBooking = {
  approved: true,
  routeApproved: true,
  budgetApproved: false,
  membersConfirmed: false,
  items: [{ id: 'bk_1' } as PortableBooking['items'][number]],
  payments: [{ id: 'pay_1' } as PortableBooking['payments'][number]],
  fund: { closed: false, contributions: [] },
  subgroups: [],
  checklist: [{ id: 'chk_1', text: 'Pasaportes', done: false }],
};
const agenda: PortableAgenda = {
  entries: [{ id: 'ag_1' } as PortableAgenda['entries'][number]],
  meta: { ent_ag_1: { done: true, rating: 4, review: '', photo: '' } },
};

const native = (marks: {
  gate?: boolean;
  log?: boolean;
  payments?: boolean;
  fund?: boolean;
}): NativeSections => ({
  bookings: marks.gate
    ? {
        schema: 1,
        gate: { createdAt: 'a', updatedAt: 'a', data: {} },
        items: [
          {
            id: U1,
            sourceKey: `lodging_${U2}`,
            legacyId: null,
            code: 'ABC123',
            createdAt: 'a',
            updatedAt: 'a',
            data: {},
          },
        ],
      }
    : null,
  agenda: marks.log
    ? {
        schema: 1,
        entries: [],
        experiences: [
          {
            itemKey: `booking:${U1}`,
            photo: { fileId: U2, mimeType: 'image/jpeg', sizeBytes: 1 },
            photoData: 'data:image/jpeg;base64,/9j/',
            createdAt: 'a',
            updatedAt: 'a',
            data: {},
          },
        ],
        legacyImport: { id: 'm1', appliedAt: 'a', checksum: 'x', counts: {}, idMap: {} },
      }
    : null,
  ...(marks.payments || marks.fund
    ? {
        finance: {
          schema: 1,
          payments: marks.payments
            ? [
                {
                  id: U1,
                  legacyId: null,
                  receipt: { fileId: U2, mimeType: 'application/pdf', sizeBytes: 10 },
                  receiptData: 'data:application/pdf;base64,JVBERi0=',
                  createdAt: 'a',
                  updatedAt: 'a',
                  data: { from: U2, to: U1 },
                },
              ]
            : [],
          exchangeRates: null,
          commonFund: marks.fund
            ? {
                createdAt: 'a',
                updatedAt: 'a',
                data: { closed: false, contributions: [{ id: U1, memberId: U2 }] },
              }
            : null,
          paymentsMigration: marks.payments
            ? { id: 'm2', appliedAt: 'a', checksum: 'x', counts: {}, idMap: {} }
            : null,
        },
      }
    : {}),
});

describe('Lo consumido del payload (adenda S05 de ADR-005)', () => {
  it('la marca de cada feature decide qué está consumido', () => {
    expect(consumedParts(undefined)).toEqual({
      booking: false,
      agenda: false,
      payments: false,
      fund: false,
    });
    expect(consumedParts(native({ gate: true }))).toEqual({
      booking: true,
      agenda: false,
      payments: false,
      fund: false,
    });
    expect(consumedParts(native({ log: true }))).toEqual({
      booking: false,
      agenda: true,
      payments: false,
      fund: false,
    });
    expect(consumedParts(native({ payments: true, fund: true }))).toEqual({
      booking: false,
      agenda: false,
      payments: true,
      fund: true,
    });
  });

  it('split deja en el payload solo lo no consumido y join lo devuelve igual', () => {
    const parts = { booking: true, agenda: true, payments: false, fund: false };
    const split = splitConsumed(booking, agenda, parts);
    expect(split.booking.items).toEqual([]);
    expect(split.booking.checklist).toEqual([]);
    expect(split.booking.approved).toBe(false);
    expect(split.booking.payments).toEqual(booking.payments);
    expect(split.agenda).toEqual({ entries: [], meta: {} });
    expect(joinConsumed(split.booking, split.agenda, split.consumed, parts)).toEqual({
      booking,
      agenda,
    });

    const withFinance = splitConsumed(booking, agenda, {
      booking: true,
      agenda: true,
      payments: true,
      fund: true,
    });
    expect(withFinance.booking.payments).toEqual([]);
    expect(withFinance.booking.fund).toEqual({ closed: false, contributions: [] });
    expect(
      joinConsumed(withFinance.booking, withFinance.agenda, withFinance.consumed, {
        booking: true,
        agenda: true,
        payments: true,
        fund: true,
      }),
    ).toEqual({ booking, agenda });
  });

  it('sin marca, el original consumido se descarta (no se reconsume)', () => {
    const all = { booking: true, agenda: true, payments: true, fund: true };
    const { consumed } = splitConsumed(booking, agenda, all);
    const none = { booking: false, agenda: false, payments: false, fund: false };
    const empty = splitConsumed(booking, agenda, all);
    expect(joinConsumed(empty.booking, empty.agenda, consumed, none)).toEqual({
      booking: empty.booking,
      agenda: empty.agenda,
    });
  });

  it('sin nada consumido, split no toca nada', () => {
    const split = splitConsumed(booking, agenda, {
      booking: false,
      agenda: false,
      payments: false,
      fund: false,
    });
    expect(split).toEqual({ booking, agenda, consumed: {} });
  });
});

describe('Secciones nativas', () => {
  it('cuenta partidas, pagos, aportes, entradas, experiencias, fotos y recibos', () => {
    expect(countNative(native({ gate: true, log: true }))).toEqual({
      bookingItems: 1,
      payments: 0,
      contributions: 0,
      agendaEntries: 0,
      experiences: 1,
      attachments: 1,
    });
    expect(countNative(native({ payments: true, fund: true }))).toEqual({
      bookingItems: 0,
      payments: 1,
      contributions: 1,
      agendaEntries: 0,
      experiences: 0,
      attachments: 1,
    });
    expect(countNative(undefined).bookingItems).toBe(0);
  });

  it('sin opciones quita localizadores, fotos y recibos, y los cuenta (D-07, D-27)', () => {
    const r = stripNative(native({ gate: true, log: true, payments: true }), {
      includePersonalData: false,
      includeAttachments: false,
    });
    expect(r.codes).toBe(1);
    expect(r.attachments).toBe(2);
    expect(r.v1.bookings!.items[0]!.code).toBe('');
    expect(r.v1.agenda!.experiences[0]!.photo).toBeNull();
    expect(r.v1.agenda!.experiences[0]!.photoData).toBeUndefined();
    expect(r.v1.finance!.payments[0]!.receipt).toBeNull();
    expect(r.v1.finance!.payments[0]!.receiptData).toBeUndefined();
  });

  it('con opciones lo conserva todo (D-46)', () => {
    const v1 = native({ gate: true, log: true });
    const r = stripNative(v1, { includePersonalData: true, includeAttachments: true });
    expect(r).toEqual({ v1, codes: 0, attachments: 0 });
  });

  it('remapUuids reescribe de forma coherente los ids del viaje y de la sección, también en claves', () => {
    let n = 0;
    const fresh = () => `00000000-0000-4000-8000-00000000000${++n}`;
    const v1 = native({ gate: true, log: true });
    const known = new Map([[U2, '99999999-9999-4999-8999-999999999999']]);
    const out = remapUuids(v1, known, fresh, nativeIds(v1));
    const item = out.bookings!.items[0]!;
    expect(item.id).toBe('00000000-0000-4000-8000-000000000001');
    expect(item.sourceKey).toBe('lodging_99999999-9999-4999-8999-999999999999');
    expect(out.agenda!.experiences[0]!.itemKey).toBe(`booking:${item.id}`);
    expect(out.agenda!.experiences[0]!.photo!.fileId).toBe('99999999-9999-4999-8999-999999999999');
    expect(remapUuids({ [U1]: U1 }, new Map(), fresh, new Set([U1]))).toEqual({
      '00000000-0000-4000-8000-000000000002': '00000000-0000-4000-8000-000000000002',
    });
  });

  it('remapUuids no toca un UUID que no identifica nada del viaje (URL o nota del usuario)', () => {
    const url = 'https://reservas.example/confirmacion/33333333-3333-4333-8333-333333333333';
    const v1 = native({ gate: true });
    const withUrl: NativeSections = {
      ...v1,
      bookings: {
        ...v1.bookings!,
        items: [{ ...v1.bookings!.items[0]!, data: { url, notes: url } }],
      },
    };
    const out = remapUuids(withUrl, new Map(), () => 'nuevo', nativeIds(withUrl));
    expect(out.bookings!.items[0]!.data).toEqual({ url, notes: url });
    expect(out.bookings!.items[0]!.id).toBe('nuevo');
  });

  it('remapUuids renueva ids propios de finance y remapea integrantes del viaje', () => {
    let n = 0;
    const fresh = () => `00000000-0000-4000-8000-00000000000${++n}`;
    const U3 = '33333333-3333-4333-8333-333333333333';
    const U4 = '44444444-4444-4444-8444-444444444444';
    const v1: NativeSections = {
      bookings: null,
      agenda: null,
      finance: {
        schema: 1,
        payments: [
          {
            id: U1,
            legacyId: null,
            receipt: { fileId: U3, mimeType: 'application/pdf', sizeBytes: 10 },
            createdAt: 'a',
            updatedAt: 'a',
            data: { from: U2, to: U4 },
          },
        ],
        exchangeRates: null,
        commonFund: {
          createdAt: 'a',
          updatedAt: 'a',
          data: { closed: false, contributions: [{ id: U1, memberId: U2 }] },
        },
        paymentsMigration: { id: U4, appliedAt: 'a', checksum: 'x', counts: {}, idMap: {} },
      },
    };
    const known = new Map([[U2, '99999999-9999-4999-8999-999999999999']]);
    const out = remapUuids(v1, known, fresh, nativeIds(v1));
    const p = out.finance!.payments[0]!;
    expect(p.id).not.toBe(U1);
    expect(p.receipt!.fileId).not.toBe(U3);
    expect(p.data['from']).toBe('99999999-9999-4999-8999-999999999999');
    const c = (
      out.finance!.commonFund!.data['contributions'] as { id: string; memberId: string }[]
    )[0]!;
    expect(c.id).toBe(p.id);
    expect(c.memberId).toBe('99999999-9999-4999-8999-999999999999');
    expect(out.finance!.paymentsMigration!.id).not.toBe(U4);
  });
});

describe('Portada de V1 en la sección nativa (M2)', () => {
  const U3 = '33333333-3333-4333-8333-333333333333';
  const withCover: NativeSections = {
    bookings: null,
    agenda: null,
    cover: { fileId: U3, mimeType: 'image/jpeg', sizeBytes: 10 },
    coverData: 'data:image/jpeg;base64,/9j/',
  };

  it('cuenta como adjunto y su fileId es un id propio (una copia lo renueva)', () => {
    expect(countNative(withCover).attachments).toBe(1);
    expect(countNative({ ...withCover, coverData: undefined }).attachments).toBe(1);
    expect(nativeIds(withCover).has(U3)).toBe(true);
    const known = new Map<string, string>();
    const remapped = remapUuids(withCover, known, () => U1, nativeIds(withCover));
    expect(remapped.cover?.fileId).toBe(U1);
  });

  it('sin «incluir adjuntos» se quita referencia e imagen y se cuenta (D-27)', () => {
    const r = stripNative(withCover, { includePersonalData: true, includeAttachments: false });
    expect(r.v1.cover).toBeNull();
    expect(r.v1.coverData).toBeUndefined();
    expect(r.attachments).toBe(1);
    expect(countNative(r.v1).attachments).toBe(0);
  });

  it('con «incluir adjuntos» se conserva (D-46); un v6 sin portada sigue sin la clave', () => {
    const r = stripNative(withCover, { includePersonalData: false, includeAttachments: true });
    expect(r.v1).toEqual(withCover);
    const old = stripNative(native({ gate: true }), {
      includePersonalData: true,
      includeAttachments: false,
    });
    expect('cover' in old.v1).toBe(false);
  });

  it('cuenta, omite y remapea comprobantes adjuntos en partidas de bookings', () => {
    const receiptId = '55555555-5555-4555-8555-555555555555';
    const withBookingReceipt: NativeSections = {
      bookings: {
        schema: 1,
        gate: { createdAt: 'a', updatedAt: 'a', data: {} },
        items: [
          {
            id: U1,
            sourceKey: null,
            legacyId: null,
            code: '',
            receipt: { fileId: receiptId, mimeType: 'image/png', sizeBytes: 120 },
            receiptData: 'data:image/png;base64,iVBORw0=',
            createdAt: 'a',
            updatedAt: 'a',
            data: {},
          },
        ],
      },
      agenda: null,
    };
    expect(countNative(withBookingReceipt).attachments).toBe(1);
    expect(nativeIds(withBookingReceipt).has(receiptId)).toBe(true);

    const stripped = stripNative(withBookingReceipt, {
      includePersonalData: true,
      includeAttachments: false,
    });
    expect(stripped.attachments).toBe(1);
    expect(stripped.v1.bookings!.items[0]!.receipt).toBeNull();
    expect(stripped.v1.bookings!.items[0]!.receiptData).toBeUndefined();

    let n = 0;
    const remapped = remapUuids(
      withBookingReceipt,
      new Map(),
      () => `00000000-0000-4000-8000-00000000001${++n}`,
      nativeIds(withBookingReceipt),
    );
    expect(remapped.bookings!.items[0]!.receipt!.fileId).not.toBe(receiptId);
  });
});

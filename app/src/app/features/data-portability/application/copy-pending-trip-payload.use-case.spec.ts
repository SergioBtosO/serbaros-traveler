import type { PendingTripPayload } from '../domain/pending-trip-payload';
import type { PortableBooking } from '../domain/portable-trip';
import {
  FixedConsumptionMarks,
  InMemoryPendingTripPayloadStore,
} from '../testing/in-memory-portability-doubles';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { CopyPendingTripPayload } from './copy-pending-trip-payload.use-case';

const TRIP = '10000000-0000-4000-8000-000000000001';
const COPY = '20000000-0000-4000-8000-000000000001';
const ANA = '10000000-0000-4000-8000-0000000000a1';
const ANA2 = '20000000-0000-4000-8000-0000000000a1';
const STOP = '10000000-0000-4000-8000-0000000000b1';
const STOP2 = '20000000-0000-4000-8000-0000000000b1';
const ITEM = '10000000-0000-4000-8000-0000000000c1';
const PAY = '10000000-0000-4000-8000-0000000000d1';
const NOTE_UUID = '90000000-0000-4000-8000-000000000009';

const payload: PendingTripPayload = {
  tripId: TRIP,
  payloadVersion: 1,
  booking: {
    approved: true,
    routeApproved: true,
    budgetApproved: false,
    membersConfirmed: false,
    items: [{ id: ITEM, routeStopId: STOP, payerId: ANA } as PortableBooking['items'][number]],
    payments: [
      {
        id: PAY,
        fromId: ANA,
        toId: '__fund__',
        notes: `ref ${NOTE_UUID}`,
      } as PortableBooking['payments'][number],
    ],
    fund: {
      closed: true,
      contributions: [{ id: 'fc_1', memberId: ANA } as PortableBooking['fund']['contributions'][0]],
    },
    subgroups: [{ id: 'sg_1', name: 'Pareja', types: [], memberIds: [ANA] }],
    checklist: [{ id: 'chk_1', text: 'Pasaportes', done: false }],
  },
  agenda: {
    entries: [{ id: 'ag_1' } as PendingTripPayload['agenda']['entries'][number]],
    meta: {
      [`leg_${STOP}`]: { done: true, rating: 5, review: '', photo: '' },
      [`bk_${ITEM}`]: { done: true, rating: 4, review: '', photo: '' },
    },
  },
  history: [{ id: 'h1', ts: '2027-01-01T00:00:00.000Z', category: 'x', message: 'y' }],
  coverImage: 'data:image/jpeg;base64,/9j/',
  legacy: { id: 'trip_1', idMap: { [STOP]: 'stop_1', [ANA]: 'trv_1', [ITEM]: 'bk_1' } },
};

const ids = new Map([
  [TRIP, COPY],
  [ANA, ANA2],
  [STOP, STOP2],
]);

function setup(marks = new FixedConsumptionMarks()) {
  const store = new InMemoryPendingTripPayloadStore(new Map([[TRIP, payload]]));
  return { store, copy: new CopyPendingTripPayload(store, marks, new SequentialIdGenerator()) };
}

describe('CopyPendingTripPayload (DuplicateTrip, deuda de S05)', () => {
  it('sin nada consumido copia todo con los ids de la copia y la traza con el id de la copia', async () => {
    const { store, copy } = setup();
    await copy.execute(TRIP, COPY, ids);
    const out = store.rows.get(COPY)!;
    expect(out.tripId).toBe(COPY);
    // Los ids propios del payload se renuevan (finance no chocará entre original y copia), de forma
    // coherente en el contenido, en las claves de agenda.meta y en la traza.
    const item = out.booking.items[0]!;
    expect(item).toMatchObject({ routeStopId: STOP2, payerId: ANA2 });
    expect(item.id).not.toBe(ITEM);
    expect(out.booking.payments[0]!.id).not.toBe(PAY);
    expect(out.booking.approved).toBe(true);
    expect(out.booking.payments[0]).toMatchObject({ fromId: ANA2, toId: '__fund__' });
    // Un UUID que no identifica nada del viaje (en una nota) no se toca.
    expect(out.booking.payments[0]!.notes).toBe(`ref ${NOTE_UUID}`);
    expect(out.booking.fund).toEqual({
      closed: true,
      contributions: [{ id: 'fc_1', memberId: ANA2 }],
    });
    expect(out.booking.subgroups[0]!.memberIds).toEqual([ANA2]);
    expect(Object.keys(out.agenda.meta)).toEqual([`leg_${STOP2}`, `bk_${item.id}`]);
    expect(out.legacy).toEqual({
      id: COPY,
      idMap: { [STOP2]: 'stop_1', [ANA2]: 'trv_1', [item.id]: 'bk_1' },
    });
    expect(out.history).toEqual([]);
    expect(out.coverImage).toBe(payload.coverImage);
    // El original no cambia.
    expect(store.rows.get(TRIP)).toBe(payload);
  });

  it('no copia lo consumido: reservas si la copia ya tiene puerta, agenda si el original tiene registro', async () => {
    const { store, copy } = setup(new FixedConsumptionMarks(new Set([COPY]), new Set([TRIP])));
    await copy.execute(TRIP, COPY, ids);
    const out = store.rows.get(COPY)!;
    expect(out.booking.items).toEqual([]);
    expect(out.booking.checklist).toEqual([]);
    expect(out.booking.approved || out.booking.routeApproved).toBe(false);
    expect(out.agenda).toEqual({ entries: [], meta: {} });
    // Lo que consumirá finance sigue.
    expect(out.booking.payments).toHaveLength(1);
    expect(out.booking.fund.closed).toBe(true);
    expect(out.booking.subgroups).toHaveLength(1);
  });

  it('sin payload en el original no escribe nada', async () => {
    const store = new InMemoryPendingTripPayloadStore();
    await new CopyPendingTripPayload(
      store,
      new FixedConsumptionMarks(),
      new SequentialIdGenerator(),
    ).execute(TRIP, COPY, ids);
    expect(store.rows.size).toBe(0);
  });
});

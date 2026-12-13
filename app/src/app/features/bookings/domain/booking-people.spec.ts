import type { BookingItemId, MemberId, StopId, TripId } from '@/shared/kernel/domain/ids';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { Instant } from '@/shared/kernel/domain/time';
import type { BookingItem } from './booking-item';
import {
  chosenPeople,
  freezeParticipants,
  legKey,
  lodgingKey,
  parseSourceKey,
  resolveParticipants,
  type BookingMember,
  type TripPeople,
} from './booking-people';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = uuid(101) as MemberId;
const B = uuid(102) as MemberId;
const C = uuid(103) as MemberId;
const D = uuid(104) as MemberId;
const S0 = uuid(201) as StopId;
const S1 = uuid(202) as StopId;

const people = (
  members: readonly BookingMember[],
  presence: [StopId, MemberId[]][] = [],
  membersMin = 2,
): TripPeople => ({ members, membersMin, presence: new Map(presence) });

const item = (patch: Partial<BookingItem>): BookingItem => ({
  id: uuid(900) as BookingItemId,
  tripId: uuid(1) as TripId,
  category: 'lodging',
  title: 'x',
  status: 'pending',
  cost: { amountMinor: 0, currency: 'EUR' },
  payer: { kind: 'none' },
  participants: { mode: 'auto', ids: [] },
  startDate: null,
  endDate: null,
  location: '',
  code: '',
  url: null,
  notes: '',
  sourceKey: null,
  source: null,
  routeStopRef: null,
  manuallyEdited: false,
  meta: newMetadata('2026-11-28T10:00:00.000Z' as Instant),
  ...patch,
});

describe('Personas de una partida (D-18) y ParticipantResolver', () => {
  const abc = people(
    [
      { id: A, status: 'confirmed' },
      { id: B, status: 'confirmed' },
      { id: C, status: 'pending' },
    ],
    [[S0, [A, B, C]]],
  );

  it('RES-02: con un pendiente presente, coste y reparto con los 2 confirmados', () => {
    expect(chosenPeople([A, B, C], abc)).toEqual({ count: 2, ids: [A, B] });
  });

  it('PER-01 b: sin confirmados presentes, los registrados presentes', () => {
    const all = people([
      { id: A, status: 'pending' },
      { id: B, status: 'pending' },
      { id: C, status: 'pending' },
    ]);
    expect(chosenPeople([A, B, C], all)).toEqual({ count: 3, ids: [A, B, C] });
  });

  it('PER-01 c: sin integrantes, el mínimo del viaje y nadie en el reparto', () => {
    expect(chosenPeople([], people([], [], 2))).toEqual({ count: 2, ids: [] });
  });

  it('RN-42: con integrantes pero nadie presente, no hay personas', () => {
    expect(chosenPeople([], abc)).toBeNull();
  });

  it('las bajas no cuentan (D-16)', () => {
    const withInactive = people([
      { id: A, status: 'inactive' },
      { id: B, status: 'pending' },
    ]);
    expect(chosenPeople([A, B], withInactive)).toEqual({ count: 1, ids: [B] });
  });

  it('parseSourceKey entiende las claves con UUID y descarta las demás', () => {
    expect(parseSourceKey(lodgingKey(S0))).toEqual({ kind: 'lodging', stop: S0 });
    expect(parseSourceKey(legKey(S0, S1))).toEqual({ kind: 'leg', from: S0, to: S1 });
    expect(parseSourceKey('ownleg_arr_madrid_roma_plane')).toBeNull();
    expect(parseSourceKey('lodging_stop_1')).toBeNull();
  });

  describe('resolveParticipants: manual > presencia > guardados > todos', () => {
    const trip = people(
      [
        { id: A, status: 'confirmed' },
        { id: B, status: 'pending' },
        { id: C, status: 'pending' },
        { id: D, status: 'inactive' },
      ],
      [
        [S0, [A, B]],
        [S1, [B, C]],
      ],
    );

    it('manual: los elegidos, aunque haya bajas', () => {
      expect(
        resolveParticipants(item({ participants: { mode: 'manual', ids: [C, D] } }), trip),
      ).toEqual([C, D]);
    });

    it('presencia con D-18 en una parada', () => {
      expect(resolveParticipants(item({ sourceKey: lodgingKey(S0) }), trip)).toEqual([A]);
    });

    it('presencia en un tramo: los que están en las dos paradas', () => {
      expect(
        resolveParticipants(item({ sourceKey: legKey(S0, S1), category: 'transport' }), trip),
      ).toEqual([B]);
    });

    it('si la parada ya no está en la ruta, los guardados sin bajas', () => {
      const gone = item({
        sourceKey: lodgingKey(uuid(299) as StopId),
        participants: { mode: 'auto', ids: [C, D] },
      });
      expect(resolveParticipants(gone, trip)).toEqual([C]);
    });

    it('sin nada guardado, todos los registrados', () => {
      expect(resolveParticipants(item({}), trip)).toEqual([A, B, C]);
      expect(
        resolveParticipants(item({ participants: { mode: 'manual', ids: [] } }), trip),
      ).toEqual([A, B, C]);
    });
  });

  describe('gasto real: la baja no reescribe lo ya repartido (D-16)', () => {
    const ids = [A, B, C, D];
    const trip = people(
      [
        { id: A, status: 'confirmed' },
        { id: B, status: 'confirmed' },
        { id: C, status: 'inactive' },
        { id: D, status: 'inactive' },
      ],
      [[S0, [A, B]]],
    );
    const real = { status: 'paid', payer: { kind: 'member', memberId: A } } as const;
    const saved = { mode: 'auto', ids } as const;

    it('real: conserva a las bajas; previsto: las quita', () => {
      expect(resolveParticipants(item({ ...real, participants: saved }), trip)).toEqual(ids);
      expect(resolveParticipants(item({ participants: saved }), trip)).toEqual([A, B]);
    });

    it('partida de ruta pagada: la presencia ya no cambia el reparto', () => {
      const paid = item({ ...real, participants: saved, sourceKey: lodgingKey(S0) });
      expect(resolveParticipants(paid, trip)).toEqual(ids);
    });

    it('al pasar a real se fija lo previsto; si ya era real, no cambia', () => {
      const pending = item({ participants: saved, sourceKey: lodgingKey(S0) });
      const paid = { ...pending, ...real };
      expect(freezeParticipants(paid, pending, trip).participants.ids).toEqual([A, B]);
      expect(freezeParticipants(paid, paid, trip)).toBe(paid);
    });
  });
});

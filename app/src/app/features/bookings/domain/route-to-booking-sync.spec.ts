import cases from '../../../../../../docs/testing/casos-financieros-S00.json';
import type { BookingItemId, MemberId, RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal, type Money } from '@/shared/kernel/domain/money';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { Instant } from '@/shared/kernel/domain/time';
import { cycleBookingStatus } from './booking-item';
import type { BookingMember, TripPeople } from './booking-people';
import {
  countMissingRouteBookings,
  syncRouteToBookings,
  type BookingRoutePlan,
  type BookingRouteStop,
  type SyncInput,
} from './route-to-booking-sync';

interface CaseShape {
  id: string;
  input: {
    travelers?: { id: string; status: BookingMember['status'] }[];
    route: { id: string; name: string; nights: number; customLodgingCostEur?: number }[];
    perPersonEstimateEur?: number;
    scenarios?: Record<string, { id: string; status: BookingMember['status'] }[]>;
    trip: { membersMin?: number };
  };
  v1Expected: Record<string, unknown>;
}
const byId = (id: string) =>
  (cases as unknown as { cases: CaseShape[] }).cases.find((c) => c.id === id)!;

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const at = '2026-11-28T10:00:00.000Z' as Instant;
const tripId = uuid(1) as TripId;
const routeId = uuid(2) as RouteId;
const memberIds = new Map<string, MemberId>();
const mid = (legacy: string) => {
  if (!memberIds.has(legacy)) memberIds.set(legacy, uuid(100 + memberIds.size) as MemberId);
  return memberIds.get(legacy)!;
};
const S0 = uuid(201) as StopId;
const S1 = uuid(202) as StopId;
const S2 = uuid(203) as StopId;

const eur = (n: number, currency: Currency = 'EUR'): Money => {
  const r = moneyFromDecimal(n, currency);
  if (!r.ok) throw new Error('money');
  return r.value;
};

const stop = (patch: Partial<BookingRouteStop> & { id: StopId }): BookingRouteStop => ({
  name: 'Ciudad',
  nights: 2,
  transportFromPrev: 'train',
  connectedFromPrev: true,
  lodgingPerPerson: eur(0),
  foodPerPerson: eur(0),
  legPerPerson: null,
  ...patch,
});

const plan = (stops: BookingRouteStop[], currency: Currency = 'EUR'): BookingRoutePlan => ({
  routeId,
  routeName: 'Ruta 1',
  currency,
  stops,
});

let n = 0;
const run = (patch: Partial<SyncInput> & Pick<SyncInput, 'plan' | 'people'>) =>
  syncRouteToBookings({
    tripId,
    existing: [],
    addMissing: true,
    newId: () => uuid(900 + ++n) as BookingItemId,
    at,
    ...patch,
  });

const peopleOf = (
  travelers: { id: string; status: BookingMember['status'] }[],
  presence: [StopId, string[]][],
  membersMin = 2,
): TripPeople => ({
  members: travelers.map((t) => ({ id: mid(t.id), status: t.status })),
  membersMin,
  presence: new Map(presence.map(([s, ids]) => [s, ids.map(mid)])),
});

describe('RouteToBookingSync (RN-39/40/42, D-18, D-45)', () => {
  const res02 = byId('RES-02');
  const travelers = res02.input.travelers!;
  const s0 = res02.input.route[0]!;
  const res02People = peopleOf(travelers, [[S0, ['A', 'B', 'C']]]);
  const expected = res02.v1Expected as Record<
    'EUR' | 'USD',
    { itemCost: string; participants: string[] }
  >;

  it('RES-02 (EUR): 180.00 EUR repartidos entre los 2 confirmados presentes', () => {
    const perPerson = eur(s0.customLodgingCostEur! * s0.nights);
    const { added } = run({
      plan: plan([stop({ id: S0, name: s0.name, nights: s0.nights, lodgingPerPerson: perPerson })]),
      people: res02People,
    });
    expect(added).toHaveLength(1);
    const item = added[0]!;
    expect(`${(item.cost.amountMinor / 100).toFixed(2)} ${item.cost.currency}`).toBe(
      expected.EUR.itemCost,
    );
    expect(item.participants).toEqual({ mode: 'auto', ids: expected.EUR.participants.map(mid) });
    expect(item).toMatchObject({
      category: 'lodging',
      status: 'pending',
      title: 'Alojamiento en Ciudad A (2 noches)',
      sourceKey: `lodging_${S0}`,
      routeStopRef: S0,
      manuallyEdited: false,
      payer: { kind: 'member', memberId: mid('A') },
    });
  });

  it('RES-02 (USD): 194.40 USD, sin redondear a entero', () => {
    const { added } = run({
      plan: plan([stop({ id: S0, nights: 2, lodgingPerPerson: eur(97.2, 'USD') })], 'USD'),
      people: res02People,
    });
    expect(added[0]!.cost).toEqual({ amountMinor: 19440, currency: 'USD' });
    expect(`${(19440 / 100).toFixed(2)} USD`).toBe(expected.USD.itemCost);
  });

  it('PER-01 a: lodging_S0 cuesta 100.00 EUR y se reparte solo entre A', () => {
    const per01 = byId('PER-01');
    const scenario = per01.input.scenarios!['a']!;
    const people = peopleOf(scenario, [[S0, scenario.map((t) => t.id)]]);
    const { added } = run({
      plan: plan([stop({ id: S0, lodgingPerPerson: eur(per01.input.perPersonEstimateEur!) })]),
      people,
    });
    expect(added[0]!.cost).toEqual(eur(100));
    expect(added[0]!.participants.ids).toEqual([mid('A')]);
  });

  it('PER-01 c: sin integrantes genera con el mínimo y sin reparto', () => {
    const { added } = run({
      plan: plan([stop({ id: S0, lodgingPerPerson: eur(100) })]),
      people: { members: [], membersMin: 2, presence: new Map() },
    });
    expect(added[0]!.cost).toEqual(eur(200));
    expect(added[0]!.participants.ids).toEqual([]);
    expect(added[0]!.payer).toEqual({ kind: 'none' });
  });

  it('RN-42: sin noches o sin nadie presente no hay alojamiento', () => {
    const people = peopleOf(travelers, [
      [S0, ['A']],
      [S1, []],
    ]);
    const { added } = run({
      plan: plan([
        stop({ id: S0, nights: 0, lodgingPerPerson: eur(50) }),
        stop({ id: S1, nights: 3, lodgingPerPerson: eur(50), legPerPerson: eur(20) }),
      ]),
      people,
    });
    expect(added).toEqual([]);
  });

  it('tramos: solo conectados y con gente en las dos paradas (onLeg)', () => {
    const people = peopleOf(travelers, [
      [S0, ['A', 'B']],
      [S1, ['A', 'B', 'C']],
      [S2, ['C']],
    ]);
    const { added } = run({
      plan: plan([
        stop({ id: S0, name: 'Madrid', nights: 0 }),
        stop({
          id: S1,
          name: 'Roma',
          nights: 0,
          legPerPerson: eur(30),
          transportFromPrev: 'plane',
        }),
        stop({
          id: S2,
          name: 'Nápoles',
          nights: 0,
          legPerPerson: eur(10),
          connectedFromPrev: false,
        }),
      ]),
      people,
    });
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({
      category: 'transport',
      title: 'Avión: Madrid → Roma',
      location: 'Madrid → Roma',
      sourceKey: `transport_${S0}_${S1}`,
      routeStopRef: S1,
      cost: eur(60),
    });
    expect(added[0]!.participants.ids).toEqual([mid('A'), mid('B')]);
  });

  it('RN-40: es idempotente por sourceKey, retira obsoletas pending sin editar y protege reales', () => {
    const p = plan([stop({ id: S0, lodgingPerPerson: eur(90) })]);
    const first = run({ plan: p, people: res02People }).added;
    const again = run({ plan: p, people: res02People, existing: first });
    expect(again).toEqual({ added: [], recalculated: [], removed: [] });

    // Parada borrada con partida aún pending sin editar: se retira de forma segura.
    expect(run({ plan: plan([]), people: res02People, existing: first })).toEqual({
      added: [],
      recalculated: [],
      removed: [first[0]!.id],
    });

    // Parada borrada con partida reservada o editada a mano: nunca se borra.
    const reserved = cycleBookingStatus(first[0]!);
    const edited = { ...first[0]!, manuallyEdited: true };
    expect(run({ plan: plan([]), people: res02People, existing: [reserved, edited] })).toEqual({
      added: [],
      recalculated: [],
      removed: [],
    });
  });

  it('RN-40: con dos partidas de la misma sourceKey no añade ni retira ninguna', () => {
    const p = plan([stop({ id: S0, lodgingPerPerson: eur(90) })]);
    const [first] = run({ plan: p, people: res02People }).added;
    const second = { ...first!, id: uuid(899) as BookingItemId };
    expect(run({ plan: p, people: res02People, existing: [first!, second] })).toEqual({
      added: [],
      recalculated: [],
      removed: [],
    });
  });

  describe('D-45: C se confirma después', () => {
    const p = plan([stop({ id: S0, lodgingPerPerson: eur(90) })]);
    const confirmed = peopleOf(
      travelers.map((t) => ({ ...t, status: 'confirmed' as const })),
      [[S0, ['A', 'B', 'C']]],
    );

    it('recalcula coste, participantes y notas de la generada pendiente sin editar', () => {
      const [item] = run({ plan: p, people: res02People }).added;
      const { added, recalculated, removed } = run({
        plan: p,
        people: confirmed,
        existing: [item!],
        addMissing: false,
      });
      expect(added).toEqual([]);
      expect(removed).toEqual([]);
      expect(recalculated).toEqual([
        {
          ...item,
          cost: eur(270),
          participants: { mode: 'auto', ids: ['A', 'B', 'C'].map(mid) },
          notes: 'Generado desde la ruta (2 noches · 3 personas)',
        },
      ]);
    });

    it('no toca las reservadas, pagadas ni editadas a mano', () => {
      const [item] = run({ plan: p, people: res02People }).added;
      const reserved = cycleBookingStatus(item!);
      const edited = { ...item!, manuallyEdited: true };
      expect(
        run({ plan: p, people: confirmed, existing: [reserved, edited], addMissing: false })
          .recalculated,
      ).toEqual([]);
    });
  });

  it('cambio de noches y medio de transporte actualiza título, notas y coste salvo título propio', () => {
    const bothPresent = peopleOf(travelers, [
      [S0, ['A', 'B', 'C']],
      [S1, ['A', 'B', 'C']],
    ]);
    const initialPlan = plan([
      stop({ id: S0, name: 'Medellín', nights: 0 }),
      stop({
        id: S1,
        name: 'Alaska',
        nights: 2,
        lodgingPerPerson: eur(100),
        transportFromPrev: 'train',
        legPerPerson: eur(50),
      }),
    ]);
    const initial = run({ plan: initialPlan, people: bothPresent }).added;
    expect(initial).toHaveLength(2);
    const renamed = { ...initial[1]!, title: 'Hotel Denali' };

    const updatedPlan = plan([
      stop({ id: S0, name: 'Medellín', nights: 0 }),
      stop({
        id: S1,
        name: 'Alaska',
        nights: 7,
        lodgingPerPerson: eur(350),
        transportFromPrev: 'plane',
        legPerPerson: eur(200),
      }),
    ]);
    const autoTitleRes = run({
      plan: updatedPlan,
      people: bothPresent,
      existing: initial,
      addMissing: false,
    });
    expect(autoTitleRes.recalculated[0]).toMatchObject({
      title: 'Avión: Medellín → Alaska',
      cost: eur(400),
    });
    expect(autoTitleRes.recalculated[1]).toMatchObject({
      title: 'Alojamiento en Alaska (7 noches)',
      notes: 'Generado desde la ruta (7 noches · 2 personas)',
      cost: eur(700),
    });

    const customTitleRes = run({
      plan: updatedPlan,
      people: bothPresent,
      existing: [initial[0]!, renamed],
      addMissing: false,
    });
    expect(customTitleRes.recalculated[1]).toMatchObject({
      title: 'Hotel Denali',
      notes: 'Generado desde la ruta (7 noches · 2 personas)',
      cost: eur(700),
    });
  });

  it('escenario Alaska: retira paradas borradas y de 0 noches, recalcula 7 noches y cuenta pendientes', () => {
    const oldMed = uuid(301) as StopId;
    const oldAk = uuid(302) as StopId;
    const oldBack = uuid(303) as StopId;
    const curMed1 = S0;
    const curAk = S1;
    const curMed2 = S2;
    const allPresent = peopleOf(
      travelers,
      [oldMed, oldAk, oldBack, curMed1, curAk, curMed2].map((id) => [id, ['A', 'B', 'C']]),
    );

    const oldBatch1 = run({
      plan: plan([
        stop({ id: oldMed, name: 'Medellín', nights: 0 }),
        stop({
          id: oldAk,
          name: 'Alaska',
          nights: 7,
          lodgingPerPerson: eur(200),
          transportFromPrev: 'plane',
          legPerPerson: eur(300),
        }),
        stop({
          id: oldBack,
          name: 'Medellín',
          nights: 0,
          transportFromPrev: 'plane',
          legPerPerson: eur(300),
        }),
      ]),
      people: allPresent,
    }).added;
    const oldBatch2 = run({
      plan: plan([
        stop({ id: curMed1, name: 'Medellín', nights: 2, lodgingPerPerson: eur(40) }),
        stop({
          id: curAk,
          name: 'Alaska',
          nights: 2,
          lodgingPerPerson: eur(200),
          transportFromPrev: 'plane',
          legPerPerson: eur(300),
        }),
        stop({
          id: curMed2,
          name: 'Medellín',
          nights: 2,
          lodgingPerPerson: eur(40),
          transportFromPrev: 'plane',
          legPerPerson: eur(300),
        }),
      ]),
      people: allPresent,
    }).added;
    const seeded = [...oldBatch1, ...oldBatch2];
    expect(seeded).toHaveLength(8);

    const finalPlan = plan([
      stop({ id: curMed1, name: 'Medellín', nights: 0 }),
      stop({
        id: curAk,
        name: 'Alaska',
        nights: 7,
        lodgingPerPerson: eur(500),
        transportFromPrev: 'plane',
        legPerPerson: eur(300),
      }),
      stop({
        id: curMed2,
        name: 'Medellín',
        nights: 0,
        transportFromPrev: 'plane',
        legPerPerson: eur(300),
      }),
    ]);
    const res = run({ plan: finalPlan, people: allPresent, existing: seeded, addMissing: false });
    expect(res.removed).toHaveLength(5);
    expect(res.recalculated).toHaveLength(1);
    expect(res.recalculated[0]).toMatchObject({
      title: 'Alojamiento en Alaska (7 noches)',
      cost: eur(1000),
    });

    const missing = countMissingRouteBookings(
      plan([
        stop({ id: curMed1, name: 'Medellín', nights: 0 }),
        stop({
          id: curAk,
          name: 'Alaska',
          nights: 7,
          lodgingPerPerson: eur(500),
          transportFromPrev: 'plane',
          legPerPerson: eur(300),
        }),
        stop({
          id: curMed2,
          name: 'Medellín',
          nights: 2,
          lodgingPerPerson: eur(40),
          transportFromPrev: 'plane',
          legPerPerson: eur(300),
        }),
      ]),
      allPresent,
      seeded.filter((i) => i.routeStopRef === curAk),
    );
    expect(missing).toBe(2);
  });
});

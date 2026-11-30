import cases from '../../../../../../docs/testing/casos-financieros-S00.json';
import type { MemberId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal, type Money } from '@/shared/kernel/domain/money';
import type { LocalDate } from '@/shared/kernel/domain/time';
import { createContribution, type Contribution, type ContributionId } from './contribution';
import {
  allocateByLargestRemainder,
  computeFundStatement,
  isRefundVisible,
} from './fund-refund-calculator';

interface FonCase {
  id: string;
  input: {
    travelers: { id: string }[];
    fund: {
      closed: boolean;
      contributions: { memberId: string; amount: number; currency: 'EUR' }[];
    };
    items: { cost: number; payerId: string }[];
    variant?: { fundClosed?: boolean };
  };
  v1Expected: {
    refund?: Record<string, string>;
    imputedContribution: Record<string, string>;
    deficitShare?: Record<string, string>;
    fundTopUpPending?: Record<string, string>;
    fund?: { contributed: string; spent: string; balance: string };
  };
}

const all = (cases as unknown as { cases: FonCase[] }).cases;
const fon = (id: string) => all.find((c) => c.id === id)!;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const eur = (value: number): Money => {
  const m = moneyFromDecimal(value, 'EUR');
  if (!m.ok) throw new Error('money');
  return m.value;
};
const dec = (m: Money) => (m.amountMinor / 100).toFixed(2);

/** Ids de las personas del caso (A, B, C…) → MemberId estables. */
function people(c: FonCase) {
  const ids = new Map(c.input.travelers.map((t, i) => [t.id, uuid(100 + i) as MemberId]));
  const back = new Map([...ids].map(([k, v]) => [v, k]));
  return { ids, back, order: [...ids.values()] };
}

function contributionsOf(c: FonCase, ids: Map<string, MemberId>): Contribution[] {
  return c.input.fund.contributions.map((raw, i) => {
    const made = createContribution({
      id: uuid(900 + i) as ContributionId,
      memberId: ids.get(raw.memberId)!,
      amount: eur(raw.amount),
      date: '2026-11-30' as LocalDate,
      method: 'Transferencia',
      notes: '',
    });
    if (!made.ok) throw new Error(made.error.code);
    return made.value;
  });
}

function spentOf(c: FonCase): Money {
  const total = c.input.items
    .filter((i) => i.payerId === '__fund__')
    .reduce((sum, i) => sum + i.cost, 0);
  return eur(total);
}

function byPerson(
  statement: ReturnType<typeof computeFundStatement>,
  back: Map<MemberId, string>,
  pick: (p: ReturnType<typeof computeFundStatement>['members'][number]) => Money,
) {
  return Object.fromEntries(statement.members.map((p) => [back.get(p.memberId)!, dec(pick(p))]));
}

describe('FundRefundCalculator: casos FON de TV1-004 (D-04, D-13 R4, D-15)', () => {
  for (const id of ['FON-01', 'FON-02', 'FON-03', 'FON-04']) {
    const c = fon(id);
    const { ids, back, order } = people(c);

    for (const closed of [c.input.fund.closed, !c.input.fund.closed]) {
      it(`${id} (${closed ? 'cerrado' : 'abierto'}): aporte imputado ${JSON.stringify(c.v1Expected.imputedContribution)}`, () => {
        const statement = computeFundStatement({
          closed,
          contributions: contributionsOf(c, ids),
          spent: spentOf(c),
          memberOrder: order,
        });
        const imputed = byPerson(statement, back, (p) => p.imputed);
        // Quien no aporta no aparece; el caso lo escribe con 0.00 (C en FON-04).
        const expected = Object.fromEntries(
          Object.entries(c.v1Expected.imputedContribution).filter(([, v]) => v !== '0.00'),
        );
        expect(imputed).toEqual(expected);
        expect(statement.closed).toBe(closed);
      });
    }

    if (c.v1Expected.refund) {
      it(`${id}: devolución del sobrante por mayor resto, empates en orden de alta`, () => {
        const statement = computeFundStatement({
          closed: true,
          contributions: contributionsOf(c, ids),
          spent: spentOf(c),
          memberOrder: order,
        });
        expect(byPerson(statement, back, (p) => p.refundShare)).toEqual(c.v1Expected.refund);
        expect(isRefundVisible(statement)).toBe(true);
      });
    }
  }

  it('FON-04: déficit repartido entre quienes aportaron, saldo −30,00 y C sin parte', () => {
    const c = fon('FON-04');
    const { ids, back, order } = people(c);
    const statement = computeFundStatement({
      closed: false,
      contributions: contributionsOf(c, ids),
      spent: spentOf(c),
      memberOrder: order,
    });
    expect(`${dec(statement.contributed)} EUR`).toBe(c.v1Expected.fund!.contributed);
    expect(`${dec(statement.spent)} EUR`).toBe(c.v1Expected.fund!.spent);
    expect(`${dec(statement.balance)} EUR`).toBe(c.v1Expected.fund!.balance);
    const deficit = Object.fromEntries(
      statement.members.map((p) => [
        back.get(p.memberId)!,
        (-p.refundShare.amountMinor / 100).toFixed(2),
      ]),
    );
    expect(deficit).toEqual(c.v1Expected.deficitShare);
    const pending = Object.fromEntries(Object.entries(deficit).map(([k, v]) => [k, `${v} EUR`]));
    expect(pending).toEqual(c.v1Expected.fundTopUpPending);
    expect(statement.unallocatedDeficit.amountMinor).toBe(0);
    expect(isRefundVisible(statement)).toBe(false);
  });

  it('la suma de aportes imputados es igual al gasto del fondo (no se cuenta dos veces)', () => {
    for (const id of ['FON-01', 'FON-02', 'FON-03', 'FON-04']) {
      const c = fon(id);
      const { ids, order } = people(c);
      const statement = computeFundStatement({
        closed: false,
        contributions: contributionsOf(c, ids),
        spent: spentOf(c),
        memberOrder: order,
      });
      const imputed = statement.members.reduce((s, p) => s + p.imputed.amountMinor, 0);
      expect(imputed).toBe(statement.spent.amountMinor);
    }
  });
});

describe('computeFundStatement: bordes', () => {
  const a = uuid(1) as MemberId;
  const b = uuid(2) as MemberId;
  const make = (
    n: number,
    memberId: MemberId,
    amount: Money,
    status: 'paid' | 'pending' = 'paid',
  ) => {
    const made = createContribution({
      id: uuid(800 + n) as ContributionId,
      memberId,
      amount,
      date: '2026-11-30' as LocalDate,
      method: 'Efectivo',
      notes: '',
      status,
    });
    if (!made.ok) throw new Error(made.error.code);
    return made.value;
  };

  it('sin aportes ni gastos: todo a 0 y sin aportantes', () => {
    const s = computeFundStatement({
      closed: false,
      contributions: [],
      spent: eur(0),
      memberOrder: [a, b],
    });
    expect(s.members).toEqual([]);
    expect([s.contributed, s.spent, s.balance, s.pending].map((m) => m.amountMinor)).toEqual([
      0, 0, 0, 0,
    ]);
  });

  it('el fondo gasta sin aportes: déficit sin repartir (la UI avisa)', () => {
    const s = computeFundStatement({
      closed: false,
      contributions: [],
      spent: eur(30),
      memberOrder: [a, b],
    });
    expect(s.unallocatedDeficit).toEqual(eur(30));
    expect(s.members).toEqual([]);
  });

  it('suma varios aportes de la misma persona y convierte cada uno a EUR una sola vez (D-48, R2)', () => {
    const usd = moneyFromDecimal(10.8, 'USD');
    if (!usd.ok) throw new Error('money');
    const s = computeFundStatement({
      closed: false,
      contributions: [make(1, a, eur(5)), make(2, a, usd.value)],
      spent: eur(0),
      memberOrder: [a],
    });
    expect(s.members[0]!.contributed).toEqual(eur(15));
  });

  it('D-51: los aportes pendientes cuentan en lo aportado y se informan aparte', () => {
    const s = computeFundStatement({
      closed: false,
      contributions: [make(1, a, eur(60)), make(2, a, eur(18), 'pending'), make(3, b, eur(40))],
      spent: eur(118),
      memberOrder: [a, b],
    });
    expect(s.pending).toEqual(eur(18));
    expect(s.members.map((p) => dec(p.pending))).toEqual(['18.00', '0.00']);
    expect(s.balance).toEqual(eur(0));
  });

  it('ordena por orden de alta y deja al final a quien ya no figura en el viaje', () => {
    const ghost = uuid(9) as MemberId;
    const s = computeFundStatement({
      closed: false,
      contributions: [make(1, ghost, eur(1)), make(2, b, eur(1)), make(3, a, eur(1))],
      spent: eur(0),
      memberOrder: [a, b],
    });
    expect(s.members.map((p) => p.memberId)).toEqual([a, b, ghost]);
  });

  it('RN-62: la devolución solo se muestra con el fondo cerrado y más de 0,50 EUR de sobrante', () => {
    const base = { contributions: [make(1, a, eur(10))], memberOrder: [a] };
    expect(isRefundVisible(computeFundStatement({ ...base, closed: true, spent: eur(9.5) }))).toBe(
      false,
    );
    expect(isRefundVisible(computeFundStatement({ ...base, closed: true, spent: eur(9.49) }))).toBe(
      true,
    );
    expect(isRefundVisible(computeFundStatement({ ...base, closed: false, spent: eur(0) }))).toBe(
      false,
    );
  });
});

describe('allocateByLargestRemainder (D-13, R4)', () => {
  it('reparte exacto y da los céntimos sobrantes a los mayores restos, empates por orden', () => {
    expect(allocateByLargestRemainder(10000, [10000, 10000, 10000])).toEqual([3334, 3333, 3333]);
    expect(allocateByLargestRemainder(100, [1, 2])).toEqual([33, 67]);
    expect(allocateByLargestRemainder(0, [5, 5])).toEqual([0, 0]);
  });

  it('con un total negativo reparte el valor absoluto y devuelve las partes en negativo', () => {
    expect(allocateByLargestRemainder(-3000, [6000, 4000])).toEqual([-1800, -1200]);
    expect(allocateByLargestRemainder(-1, [1, 1])).toEqual([-1, 0]);
  });

  it('pesos a 0: no reparte nada', () => {
    expect(allocateByLargestRemainder(500, [0, 0])).toEqual([0, 0]);
  });
});

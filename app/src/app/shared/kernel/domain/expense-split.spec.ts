import type { MemberId } from './ids';
import {
  allocateSplitMinor,
  expenseSplitEquals,
  remapExpenseSplit,
  validateExpenseSplit,
  type ExpenseSplit,
} from './expense-split';

const ANA = '00000000-0000-4000-8000-000000000101' as MemberId;
const BRUNO = '00000000-0000-4000-8000-000000000102' as MemberId;
const CARLA = '00000000-0000-4000-8000-000000000103' as MemberId;

describe('expense-split', () => {
  it('allocateSplitMinor reparte por igual con desempate en orden de alta (D-13 R3)', () => {
    const out = allocateSplitMinor(100, [ANA, BRUNO, CARLA]);
    expect(out.get(ANA)).toBe(34);
    expect(out.get(BRUNO)).toBe(33);
    expect(out.get(CARLA)).toBe(33);
  });

  it('allocateSplitMinor reparte por partes enteras y decimales sumando exactamente el total', () => {
    const shares: ExpenseSplit = {
      kind: 'shares',
      entries: [
        { memberId: ANA, shares: 2 },
        { memberId: BRUNO, shares: 1 },
      ],
    };
    const out = allocateSplitMinor(1000, [ANA, BRUNO], shares);
    expect(out.get(ANA)).toBe(667);
    expect(out.get(BRUNO)).toBe(333);

    const decimals: ExpenseSplit = {
      kind: 'shares',
      entries: [
        { memberId: ANA, shares: 1.5 },
        { memberId: BRUNO, shares: 1 },
        { memberId: CARLA, shares: 0.5 },
      ],
    };
    const dec = allocateSplitMinor(3000, [ANA, BRUNO, CARLA], decimals);
    expect(dec.get(ANA)).toBe(1500);
    expect(dec.get(BRUNO)).toBe(1000);
    expect(dec.get(CARLA)).toBe(500);
  });

  it('allocateSplitMinor respeta importes exactos en EUR y escala proporcionalmente en moneda extranjera', () => {
    const exact: ExpenseSplit = {
      kind: 'exact',
      entries: [
        { memberId: ANA, amountMinor: 7000 },
        { memberId: BRUNO, amountMinor: 3000 },
      ],
    };
    const eur = allocateSplitMinor(10000, [ANA, BRUNO], exact);
    expect(eur.get(ANA)).toBe(7000);
    expect(eur.get(BRUNO)).toBe(3000);

    // 100 USD convertidos a 92,59 EUR (9259 céntimos): mantiene Σ = 9259 al céntimo
    const usdToEur = allocateSplitMinor(9259, [ANA, BRUNO], exact);
    expect((usdToEur.get(ANA) ?? 0) + (usdToEur.get(BRUNO) ?? 0)).toBe(9259);
    expect(usdToEur.get(ANA)).toBe(6481);
    expect(usdToEur.get(BRUNO)).toBe(2778);
  });

  it('validateExpenseSplit valida conjunto de participantes, partes y cuadre de importes', () => {
    expect(validateExpenseSplit(undefined, 1000, [ANA, BRUNO]).ok).toBe(true);
    expect(validateExpenseSplit({ kind: 'equal' }, 1000, [ANA, BRUNO]).ok).toBe(true);

    const mismatchSet = validateExpenseSplit(
      { kind: 'shares', entries: [{ memberId: ANA, shares: 2 }] },
      1000,
      [ANA, BRUNO],
    );
    expect(mismatchSet.ok).toBe(false);
    if (!mismatchSet.ok) expect(mismatchSet.error.code).toBe('BOOKING_SPLIT_INVALID');

    const badShare = validateExpenseSplit(
      {
        kind: 'shares',
        entries: [
          { memberId: ANA, shares: 0 },
          { memberId: BRUNO, shares: 1 },
        ],
      },
      1000,
      [ANA, BRUNO],
    );
    expect(badShare.ok).toBe(false);
    if (!badShare.ok) expect(badShare.error.code).toBe('BOOKING_SPLIT_SHARES_INVALID');

    const badSum = validateExpenseSplit(
      {
        kind: 'exact',
        entries: [
          { memberId: ANA, amountMinor: 600 },
          { memberId: BRUNO, amountMinor: 300 },
        ],
      },
      1000,
      [ANA, BRUNO],
    );
    expect(badSum.ok).toBe(false);
    if (!badSum.ok) expect(badSum.error.code).toBe('BOOKING_SPLIT_SUM_MISMATCH');

    const validExact = validateExpenseSplit(
      {
        kind: 'exact',
        entries: [
          { memberId: ANA, amountMinor: 700 },
          { memberId: BRUNO, amountMinor: 300 },
        ],
      },
      1000,
      [ANA, BRUNO],
    );
    expect(validExact.ok).toBe(true);
  });

  it('remapExpenseSplit y expenseSplitEquals funcionan con igualdad independiente del orden', () => {
    const splitA: ExpenseSplit = {
      kind: 'shares',
      entries: [
        { memberId: ANA, shares: 2 },
        { memberId: BRUNO, shares: 1 },
      ],
    };
    const splitB: ExpenseSplit = {
      kind: 'shares',
      entries: [
        { memberId: BRUNO, shares: 1 },
        { memberId: ANA, shares: 2 },
      ],
    };
    expect(expenseSplitEquals(splitA, splitB)).toBe(true);
    expect(expenseSplitEquals(undefined, { kind: 'equal' })).toBe(true);
    expect(expenseSplitEquals(splitA, undefined)).toBe(false);

    const remapped = remapExpenseSplit(splitA, new Map([[ANA, CARLA]]));
    expect(remapped).toEqual({
      kind: 'shares',
      entries: [
        { memberId: CARLA, shares: 2 },
        { memberId: BRUNO, shares: 1 },
      ],
    });
  });
});

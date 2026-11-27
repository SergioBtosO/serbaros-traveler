import cases from '../../../../../../docs/testing/casos-financieros-S00.json';
import type { Member } from './member';
import { headcountOf } from './headcount-policy';

/**
 * HeadcountPolicy (D-01) frente a PER-01 (docs/testing/casos-financieros-S00.json): la misma cifra
 * en Dashboard, Presupuesto, Reservas y meta de grupo, con su origen para rotularla.
 */
interface Per01 {
  readonly input: {
    readonly trip: { readonly membersMin: number };
    readonly scenarios: Record<'a' | 'b' | 'c', readonly { readonly status: Member['status'] }[]>;
  };
  readonly v1Expected: Record<'a' | 'b' | 'c', { readonly headcount: number }>;
}

const per01 = (cases as unknown as { cases: ({ id: string } & Per01)[] }).cases.find(
  (c) => c.id === 'PER-01',
)!;

describe('HeadcountPolicy (D-01, PER-01)', () => {
  it.each([
    ['a', 'confirmed'],
    ['b', 'registered'],
    ['c', 'minimum'],
  ] as const)('escenario %s: la cifra de PER-01, desde %s', (scenario, basis) => {
    const members = per01.input.scenarios[scenario];
    expect(headcountOf(members, per01.input.trip.membersMin)).toEqual({
      count: per01.v1Expected[scenario].headcount,
      basis,
    });
  });

  it('las bajas no cuentan como registrados (D-16)', () => {
    expect(headcountOf([{ status: 'inactive' }, { status: 'pending' }], 4)).toEqual({
      count: 1,
      basis: 'registered',
    });
    expect(headcountOf([{ status: 'inactive' }], 4)).toEqual({ count: 4, basis: 'minimum' });
  });
});

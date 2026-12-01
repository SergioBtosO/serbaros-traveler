import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import {
  closeFund,
  confirmContribution,
  contribute,
  newCommonFund,
  removeContribution,
  reopenFund,
  settleDeficit,
} from './common-fund';
import { createContribution, type ContributionId } from './contribution';
import { computeFundStatement } from './fund-refund-calculator';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const at = '2026-11-30T10:00:00.000Z' as Instant;
const date = '2026-11-30' as LocalDate;
const A = uuid(101) as MemberId;
const B = uuid(102) as MemberId;
const C = uuid(103) as MemberId;
const order = [A, B, C];
const eur = (euros: number): Money => ({ amountMinor: euros * 100, currency: 'EUR' });

function made(n: number, memberId: MemberId, euros: number) {
  const c = createContribution({
    id: uuid(900 + n) as ContributionId,
    memberId,
    amount: eur(euros),
    date,
    method: 'Transferencia',
    notes: '',
  });
  if (!c.ok) throw new Error(c.error.code);
  return c.value;
}

/** Fondo del caso FON-04: A 60, B 40; el fondo gasta 130. */
function fon04() {
  let fund = newCommonFund(uuid(1) as TripId, at);
  for (const c of [made(1, A, 60), made(2, B, 40)]) {
    const r = contribute(fund, c);
    if (!r.ok) throw new Error(r.error.code);
    fund = r.value;
  }
  return fund;
}

let next = 0;
const newId = () => uuid(700 + ++next) as ContributionId;

describe('CommonFund (D-04, D-15, D-51)', () => {
  it('nace abierto, vacío y sin traza legacy', () => {
    const fund = newCommonFund(uuid(1) as TripId, at);
    expect(fund).toMatchObject({ closed: false, contributions: [], legacyImport: null });
    expect(fund.meta.version).toBe(1);
  });

  it('aporta también con el fondo cerrado (paridad: cerrar no bloquea movimientos)', () => {
    const closed = closeFund(newCommonFund(uuid(1) as TripId, at));
    const r = contribute(closed, made(1, A, 10));
    expect(r.ok).toBe(true);
  });

  it('rechaza un id de aporte repetido', () => {
    const fund = fon04();
    const r = contribute(fund, made(1, C, 5));
    expect(r.ok ? null : r.error.code).toBe('CONTRIBUTION_DUPLICATED');
  });

  it('cierra y reabre sin tocar los aportes', () => {
    const fund = fon04();
    const closed = closeFund(fund);
    expect(closed.closed).toBe(true);
    expect(reopenFund(closed)).toEqual(fund);
  });

  it('quita un aporte y avisa si ya no existe', () => {
    const fund = fon04();
    const r = removeContribution(fund, uuid(901) as ContributionId);
    expect(r.ok && r.value.contributions.map((c) => c.memberId)).toEqual([B]);
    const missing = removeContribution(fund, uuid(999) as ContributionId);
    expect(missing.ok ? null : missing.error.code).toBe('CONTRIBUTION_NOT_FOUND');
  });

  describe('settleDeficit (D-51)', () => {
    it('por defecto: un aporte pendiente por aportante con su parte del déficit (FON-04: 18 y 12)', () => {
      const fund = fon04();
      const before = computeFundStatement({ ...fund, spent: eur(130), memberOrder: order });
      const r = settleDeficit(fund, {
        statement: before,
        mode: { kind: 'pending-shares' },
        newId,
        date,
      });
      if (!r.ok) throw new Error(r.error.code);
      const added = r.value.contributions.slice(2);
      expect(added.map((c) => [c.memberId, c.amountEur.amountMinor, c.status, c.origin])).toEqual([
        [A, 1800, 'pending', 'deficit-share'],
        [B, 1200, 'pending', 'deficit-share'],
      ]);
      const after = computeFundStatement({ ...r.value, spent: eur(130), memberOrder: order });
      expect(after.balance.amountMinor).toBe(0);
      expect(after.pending.amountMinor).toBe(3000);
      // Los aportes imputados no cambian: D-51 registra lo que D-15 ya imputaba.
      expect(after.members.map((p) => p.imputed)).toEqual(before.members.map((p) => p.imputed));
    });

    it('si consta quién lo adelantó: un aporte pagado suyo por todo el déficit', () => {
      const fund = fon04();
      const before = computeFundStatement({ ...fund, spent: eur(130), memberOrder: order });
      const r = settleDeficit(fund, {
        statement: before,
        mode: { kind: 'advanced-by', memberId: C },
        newId,
        date,
      });
      if (!r.ok) throw new Error(r.error.code);
      const added = r.value.contributions.at(-1)!;
      expect([added.memberId, added.amountEur.amountMinor, added.status, added.origin]).toEqual([
        C,
        3000,
        'paid',
        'deficit-advance',
      ]);
      const after = computeFundStatement({ ...r.value, spent: eur(130), memberOrder: order });
      expect(after.balance.amountMinor).toBe(0);
      expect(after.members.find((p) => p.memberId === C)!.imputed).toEqual(eur(30));
    });

    it('sin déficit no registra nada', () => {
      const fund = fon04();
      const statement = computeFundStatement({ ...fund, spent: eur(100), memberOrder: order });
      const r = settleDeficit(fund, { statement, mode: { kind: 'pending-shares' }, newId, date });
      expect(r.ok ? null : r.error.code).toBe('FUND_NO_DEFICIT');
    });

    it('sin aportantes, el reparto por defecto no es posible: hay que decir quién lo adelantó', () => {
      const fund = newCommonFund(uuid(1) as TripId, at);
      const statement = computeFundStatement({ ...fund, spent: eur(30), memberOrder: order });
      const r = settleDeficit(fund, { statement, mode: { kind: 'pending-shares' }, newId, date });
      expect(r.ok ? null : r.error.code).toBe('FUND_DEFICIT_NO_CONTRIBUTORS');
      const advanced = settleDeficit(fund, {
        statement,
        mode: { kind: 'advanced-by', memberId: A },
        newId,
        date,
      });
      expect(advanced.ok).toBe(true);
    });
  });

  it('confirma un aporte pendiente (pasa a pagado) y rechaza confirmar uno ya pagado', () => {
    const fund = fon04();
    const statement = computeFundStatement({ ...fund, spent: eur(130), memberOrder: order });
    const settled = settleDeficit(fund, {
      statement,
      mode: { kind: 'pending-shares' },
      newId,
      date,
    });
    if (!settled.ok) throw new Error(settled.error.code);
    const pending = settled.value.contributions.find((c) => c.status === 'pending')!;
    const r = confirmContribution(settled.value, pending.id);
    expect(r.ok && r.value.contributions.find((c) => c.id === pending.id)!.status).toBe('paid');
    const again = confirmContribution(fund, uuid(901) as ContributionId);
    expect(again.ok ? null : again.error.code).toBe('CONTRIBUTION_NOT_PENDING');
  });
});

import type { BookingItemId, MemberId } from '@/shared/kernel/domain/ids';
import { categoryTotals, expenseTotals, refundsTotal } from './balance';
import { calculateSettlement, type SettlementExpense } from './settlement-calculator';

const ANA = '00000000-0000-4000-8000-000000000101' as MemberId;
const BRUNO = '00000000-0000-4000-8000-000000000102' as MemberId;
const CARLA = '00000000-0000-4000-8000-000000000103' as MemberId;

const eur = (amountMinor: number) => ({ amountMinor, currency: 'EUR' as const });

describe('SettlementCalculator y totales con ingresos y devoluciones', () => {
  it('reembolso recibido por quien pagó reduce gasto real, cuota y transferencia pendiente', () => {
    const expenses: SettlementExpense[] = [
      {
        itemId: 'e1' as BookingItemId,
        amount: eur(20_000),
        payer: { kind: 'member', memberId: ANA },
        participants: [ANA, BRUNO],
        kind: 'actual',
      },
      {
        itemId: 'e2' as BookingItemId,
        direction: 'income',
        amount: eur(5_000),
        payer: { kind: 'member', memberId: ANA },
        participants: [ANA, BRUNO],
        kind: 'actual',
      },
    ];
    const settlement = calculateSettlement({
      members: [ANA, BRUNO],
      expenses,
      payments: [],
      imputedContributions: [],
    });
    expect(
      settlement.balances.map((b) => [
        b.memberId,
        b.paid.amountMinor,
        b.share.amountMinor,
        b.net.amountMinor,
      ]),
    ).toEqual([
      [ANA, 15_000, 7_500, 7_500],
      [BRUNO, 0, 7_500, -7_500],
    ]);
    expect(settlement.simplified[0]!.amount.amountMinor).toBe(7_500);
    expect(settlement.pairwise[0]!.amount.amountMinor).toBe(7_500);
    expect(expenseTotals(expenses).actual.amountMinor).toBe(15_000);
    expect(refundsTotal(expenses).amountMinor).toBe(5_000);
  });

  it('reembolso recibido por otro integrante ajusta el saldo bilateral con suma cero', () => {
    const expenses: SettlementExpense[] = [
      {
        itemId: 'e1' as BookingItemId,
        amount: eur(20_000),
        payer: { kind: 'member', memberId: ANA },
        participants: [ANA, BRUNO],
        kind: 'actual',
      },
      {
        itemId: 'e2' as BookingItemId,
        direction: 'income',
        amount: eur(5_000),
        payer: { kind: 'member', memberId: BRUNO },
        participants: [ANA, BRUNO],
        kind: 'actual',
      },
    ];
    const settlement = calculateSettlement({
      members: [ANA, BRUNO],
      expenses,
      payments: [],
      imputedContributions: [],
    });
    expect(settlement.balances.map((b) => b.net.amountMinor)).toEqual([12_500, -12_500]);
    expect(settlement.simplified[0]!.amount.amountMinor).toBe(12_500);
    expect(settlement.pairwise[0]!.amount.amountMinor).toBe(12_500);
  });

  it('devolución al Fondo común reduce fundSpent y cuadra las imputaciones', () => {
    const expenses: SettlementExpense[] = [
      {
        itemId: 'e1' as BookingItemId,
        amount: eur(10_000),
        payer: { kind: 'fund' },
        participants: [ANA, BRUNO],
        kind: 'actual',
      },
      {
        itemId: 'e2' as BookingItemId,
        direction: 'income',
        amount: eur(4_000),
        payer: { kind: 'fund' },
        participants: [ANA, BRUNO],
        kind: 'actual',
      },
    ];
    const settlement = calculateSettlement({
      members: [ANA, BRUNO],
      expenses,
      payments: [],
      imputedContributions: [
        { memberId: ANA, amount: eur(3_000) },
        { memberId: BRUNO, amount: eur(3_000) },
      ],
    });
    expect(settlement.fundSpent.amountMinor).toBe(6_000);
    expect(settlement.balances.map((b) => b.net.amountMinor)).toEqual([0, 0]);
    expect(settlement.settled).toBe(true);
  });

  it('devolución con reparto desigual y reembolso total mantiene suma cero y categorías >= 0%', () => {
    const expenses: SettlementExpense[] = [
      {
        itemId: 'e1' as BookingItemId,
        amount: eur(10_000),
        payer: { kind: 'member', memberId: ANA },
        participants: [ANA, BRUNO, CARLA],
        kind: 'actual',
      },
      {
        itemId: 'e2' as BookingItemId,
        direction: 'income',
        amount: eur(10_000),
        payer: { kind: 'member', memberId: ANA },
        participants: [ANA, BRUNO, CARLA],
        split: {
          kind: 'exact',
          entries: [
            { memberId: ANA, amountMinor: 5_000 },
            { memberId: BRUNO, amountMinor: 3_000 },
            { memberId: CARLA, amountMinor: 2_000 },
          ],
        },
        kind: 'actual',
      },
    ];
    const settlement = calculateSettlement({
      members: [ANA, BRUNO, CARLA],
      expenses,
      payments: [],
      imputedContributions: [],
    });
    const sumNet = settlement.balances.reduce((acc, b) => acc + b.net.amountMinor, 0);
    expect(sumNet).toBe(0);
    expect(expenseTotals(expenses).actual.amountMinor).toBe(0);

    const cats = categoryTotals([
      { amount: eur(5_000), kind: 'actual', category: 'food' },
      { amount: eur(8_000), kind: 'actual', direction: 'income', category: 'food' },
      { amount: eur(4_000), kind: 'actual', category: 'transport' },
    ]);
    const food = cats.find((c) => c.category === 'food')!;
    const transport = cats.find((c) => c.category === 'transport')!;
    expect(food.amount.amountMinor).toBe(-3_000);
    expect(food.percent).toBe(0);
    expect(transport.percent).toBe(100);
  });
});

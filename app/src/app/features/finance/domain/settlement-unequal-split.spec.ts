import type { BookingItemId, MemberId } from '@/shared/kernel/domain/ids';
import { calculateSettlement, type SettlementExpense } from './settlement-calculator';

const ANA = '00000000-0000-4000-8000-000000000101' as MemberId;
const BRUNO = '00000000-0000-4000-8000-000000000102' as MemberId;
const CARLA = '00000000-0000-4000-8000-000000000103' as MemberId;

const eur = (amountMinor: number) => ({ amountMinor, currency: 'EUR' as const });

describe('SettlementCalculator con reparto desigual', () => {
  it('calcula cuotas y transferencias en modo Por partes (2:1) manteniendo suma cero', () => {
    const expenses: SettlementExpense[] = [
      {
        itemId: 'e1' as BookingItemId,
        amount: eur(9_000),
        payer: { kind: 'member', memberId: ANA },
        participants: [ANA, BRUNO],
        split: {
          kind: 'shares',
          entries: [
            { memberId: ANA, shares: 2 },
            { memberId: BRUNO, shares: 1 },
          ],
        },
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
      settlement.balances.map((b) => [b.memberId, b.share.amountMinor, b.net.amountMinor]),
    ).toEqual([
      [ANA, 6_000, 3_000],
      [BRUNO, 3_000, -3_000],
    ]);
    expect(settlement.simplified).toHaveLength(1);
    expect(settlement.simplified[0]!.amount.amountMinor).toBe(3_000);
    expect(settlement.pairwise).toHaveLength(1);
    expect(settlement.pairwise[0]!.amount.amountMinor).toBe(3_000);
  });

  it('reparte gasto del Fondo común Por importes exactos e incluye restos mayores en conversión a EUR', () => {
    const expenses: SettlementExpense[] = [
      {
        itemId: 'e1' as BookingItemId,
        // 100 USD convertidos a 92,59 EUR, con proporción original 70 USD / 30 USD
        amount: eur(9_259),
        payer: { kind: 'fund' },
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
      imputedContributions: [
        { memberId: ANA, amount: eur(3_087) },
        { memberId: BRUNO, amount: eur(3_086) },
        { memberId: CARLA, amount: eur(3_086) },
      ],
    });
    const totalNet = settlement.balances.reduce((sum, b) => sum + b.net.amountMinor, 0);
    expect(totalNet).toBe(0);
    expect(settlement.balances[0]!.share.amountMinor).toBe(4_629);
    expect(settlement.balances[1]!.share.amountMinor).toBe(2_778);
    expect(settlement.balances[2]!.share.amountMinor).toBe(1_852);
    expect(settlement.fundSpent.amountMinor).toBe(9_259);
  });
});

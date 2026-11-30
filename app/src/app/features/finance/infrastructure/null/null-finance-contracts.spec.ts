import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import type {
  CopyTripFinance,
  HasMemberFinanceReferencesQuery,
} from '../../application/trip-finance.contracts';
import {
  NullCopyTripFinance,
  NullGetFinanceSummariesQuery,
  NullHasMemberFinanceReferencesQuery,
} from './null-finance-contracts';
import { NullCopyTripFund, NullFundMemberReferences } from './null-fund-contracts';

describe('Adaptadores nulos de finance (arranque de S06)', () => {
  const t1 = 't1' as TripId;

  it('sin pagos ni aportes: nadie tiene referencias y no hay nada que copiar', async () => {
    const refs: HasMemberFinanceReferencesQuery = new NullHasMemberFinanceReferencesQuery();
    const copy: CopyTripFinance = new NullCopyTripFinance();
    expect(await refs.execute(t1, 'm1' as MemberId)).toBe(false);
    const at = '2026-11-30T10:00:00.000Z' as Instant;
    await expect(copy.execute(t1, 't2' as TripId, at)).resolves.toBeUndefined();
  });

  it('resumen neutro por viaje, en el orden recibido', async () => {
    const t2 = 't2' as TripId;
    const summaries = await new NullGetFinanceSummariesQuery().execute([t2, t1]);
    expect(summaries.map((s) => s.tripId)).toEqual([t2, t1]);
    expect(summaries[0]).toEqual({
      tripId: t2,
      actualSpentEur: { amountMinor: 0, currency: 'EUR' },
      pendingToSettleEur: { amountMinor: 0, currency: 'EUR' },
      payments: 0,
    });
  });

  it('el fondo, sin aportes y sin nada que copiar', async () => {
    expect(await new NullFundMemberReferences().hasContributions()).toBe(false);
    await expect(new NullCopyTripFund().execute()).resolves.toBeUndefined();
  });
});

import { Injectable } from '@angular/core';
import { zeroMoney, type Money } from '@/shared/kernel/domain/money';
import type { TripId } from '@/shared/kernel/domain/ids';
import { FundBalanceSource, type FundBalanceSnapshot } from '../../application/fund-balance-source';

/**
 * Adaptador provisional de `FundBalanceSource` hasta que se fusione `finance-fondo` (TV1-036).
 * Responde sin aportes; si hay gasto pagado por el fondo, todo queda en `unallocatedDeficitEur`.
 * Se registra en `finance.providers.ts` antes de `...FINANCE_FUND_PROVIDERS` y se borra al
 * fusionarse el fondo.
 */
@Injectable()
export class NullFundBalanceSource extends FundBalanceSource {
  forTrip(_tripId: TripId, fundSpentEur: Money): Promise<FundBalanceSnapshot> {
    const deficit = fundSpentEur.amountMinor > 0;
    return Promise.resolve({
      contributedEur: zeroMoney('EUR'),
      spentEur: fundSpentEur,
      availableEur: { amountMinor: -fundSpentEur.amountMinor + 0, currency: 'EUR' },
      unallocatedDeficitEur: deficit ? fundSpentEur : zeroMoney('EUR'),
      closed: false,
      deficit,
      imputed: [],
    });
  }
}

import { Injectable } from '@angular/core';
import type { TripId } from '@/shared/kernel/domain/ids';
import { zeroMoney } from '@/shared/kernel/domain/money';
import {
  CopyTripFinance,
  GetFinanceSummariesQuery,
  HasMemberFinanceReferencesQuery,
  type FinanceSummary,
} from '../../application/trip-finance.contracts';

/**
 * Stubs del arranque de S06: responden el valor neutro (sin pagos, sin aportes, sin gasto). La fase 2
 * (finance-saldos y finance-fondo) los sustituye por las implementaciones reales y borra esta carpeta.
 */

/** Sin pagos ni aportes guardados todavía, nadie tiene referencias financieras. */
@Injectable()
export class NullHasMemberFinanceReferencesQuery extends HasMemberFinanceReferencesQuery {
  execute(): Promise<boolean> {
    return Promise.resolve(false);
  }
}

/** No hay nada que copiar mientras finance no guarde pagos, fondo ni tasas. */
@Injectable()
export class NullCopyTripFinance extends CopyTripFinance {
  execute(): Promise<void> {
    return Promise.resolve();
  }
}

/** Gasto real 0 y nada por liquidar. */
@Injectable()
export class NullGetFinanceSummariesQuery extends GetFinanceSummariesQuery {
  execute(tripIds: readonly TripId[]): Promise<readonly FinanceSummary[]> {
    return Promise.resolve(
      tripIds.map((tripId) => ({
        tripId,
        actualSpentEur: zeroMoney('EUR'),
        pendingToSettleEur: zeroMoney('EUR'),
        payments: 0,
      })),
    );
  }
}

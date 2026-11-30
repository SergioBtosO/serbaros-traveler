import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { ExchangeRateProvider } from '@/shared/kernel/application/exchange-rate-provider';
import { FixedExchangeRateProvider } from '@/shared/infrastructure/fixed-exchange-rate-provider';
import { ExpenseSource } from './application/expense-source';
import { FINANCE_FUND_PROVIDERS } from './finance-fund.providers';
import { LegacyFinancePayloadReader } from './application/legacy-finance-payload-reader';
import {
  CopyTripFinance,
  GetFinanceSummariesQuery,
  HasMemberFinanceReferencesQuery,
} from './application/trip-finance.contracts';
import { BookingsExpenseSource } from './infrastructure/acl/bookings-expense-source';
import { PendingPayloadFinanceReader } from './infrastructure/acl/pending-payload-finance-reader';
import {
  NullCopyTripFinance,
  NullGetFinanceSummariesQuery,
  NullHasMemberFinanceReferencesQuery,
} from './infrastructure/null/null-finance-contracts';

/**
 * Composición DI de finance (arranque de S06). Va en el inyector diferido del shell (ADR-023).
 * - `ExpenseSource` (C3) y `LegacyFinancePayloadReader` (B1) ya son los ACL reales.
 * - `ExchangeRateProvider` (D-48) es la tabla fija para todos los viajes; la fase 2 (finance-saldos)
 *   lo cambia por el adaptador Dexie de `tripExchangeRates`.
 * - Los contratos para otras features responden el valor neutro hasta la fase 2, que añade los
 *   repositorios Dexie de `payments` y `commonFunds` y los casos de uso.
 */
export function provideFinanceFeature(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: ExpenseSource, useClass: BookingsExpenseSource },
    { provide: LegacyFinancePayloadReader, useClass: PendingPayloadFinanceReader },
    { provide: ExchangeRateProvider, useClass: FixedExchangeRateProvider },
    { provide: HasMemberFinanceReferencesQuery, useClass: NullHasMemberFinanceReferencesQuery },
    { provide: CopyTripFinance, useClass: NullCopyTripFinance },
    { provide: GetFinanceSummariesQuery, useClass: NullGetFinanceSummariesQuery },
    // Fondo común (TV1-036): lo compone la sesión finance-fondo en su propio archivo.
    ...FINANCE_FUND_PROVIDERS,
  ]);
}

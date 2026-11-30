import type { Provider } from '@angular/core';
import { CopyTripFund, FundMemberReferences } from './application/fund-contracts';
import {
  NullCopyTripFund,
  NullFundMemberReferences,
} from './infrastructure/null/null-fund-contracts';

/**
 * Composición DI del fondo común (TV1-036). Es de la sesión finance-fondo: aquí añade el repositorio
 * Dexie de `commonFunds`, sus casos de uso y sustituye los stubs. `provideFinanceFeature()` la incluye,
 * así que no hace falta tocar `finance.providers.ts` ni el shell.
 */
export const FINANCE_FUND_PROVIDERS: Provider[] = [
  { provide: FundMemberReferences, useClass: NullFundMemberReferences },
  { provide: CopyTripFund, useClass: NullCopyTripFund },
];

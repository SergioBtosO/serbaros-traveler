import { Optional, type Provider } from '@angular/core';
import { ActivityLog } from '@/shared/kernel/application/activity-log';
import { Clock } from '@/shared/kernel/application/clock';
import { ExchangeRateProvider } from '@/shared/kernel/application/exchange-rate-provider';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { ExpenseSource } from './application/expense-source';
import { FundBalanceQuery, WorkspaceFundBalanceSource } from './application/fund-balance';
import { FundBalanceSource } from './application/fund-balance-source';
import { CopyTripFund, FundMemberReferences } from './application/fund-contracts';
import { CommonFundRepository, FundTripReader } from './application/fund-ports';
import {
  ConfirmContribution,
  Contribute,
  DeleteContribution,
  FundSpending,
  FundWorkspace,
  GetFundOverviewQuery,
  GetTripGroupsQuery,
  SetFundClosed,
  SettleFundDeficit,
  WorkspaceCopyTripFund,
  WorkspaceFundBalanceQuery,
  WorkspaceFundMemberReferences,
} from './application/fund.use-cases';
import { LegacyFinancePayloadReader } from './application/legacy-finance-payload-reader';
import { TripsFundTripReader } from './infrastructure/acl/trips-fund-trip-reader';
import { DexieCommonFundRepository } from './infrastructure/dexie/dexie-common-fund-repository';

type W = FundWorkspace;

/**
 * Composición DI del fondo común (TV1-036). `provideFinanceFeature()` la incluye, así que no hace falta
 * tocar `finance.providers.ts` ni el shell. Usa `ExpenseSource`, `LegacyFinancePayloadReader` y
 * `ExchangeRateProvider`, que compone `finance.providers.ts`.
 * - `FundBalanceQuery` es el contrato con saldos (`fund-balance.ts`, D-04/D-15).
 * - `FundMemberReferences` y `CopyTripFund` son la parte del fondo de los contratos públicos de
 *   finance (D-16 y DuplicateTrip).
 */
export const FINANCE_FUND_PROVIDERS: Provider[] = [
  { provide: CommonFundRepository, useClass: DexieCommonFundRepository },
  { provide: FundTripReader, useClass: TripsFundTripReader },
  {
    provide: FundWorkspace,
    useFactory: (
      f: CommonFundRepository,
      l: LegacyFinancePayloadReader,
      tx: TransactionRunner,
      clock: Clock,
      log: ActivityLog | null,
    ) => new FundWorkspace(f, l, tx, clock, log ?? undefined),
    deps: [
      CommonFundRepository,
      LegacyFinancePayloadReader,
      TransactionRunner,
      Clock,
      // Opcional: las lecturas no la necesitan; sin bitácora, el workspace usa NoActivityLog.
      [new Optional(), ActivityLog],
    ],
  },
  {
    provide: FundSpending,
    useFactory: (e: ExpenseSource) => new FundSpending(e),
    deps: [ExpenseSource],
  },
  {
    provide: Contribute,
    useFactory: (w: W, t: FundTripReader, r: ExchangeRateProvider, ids: IdGenerator) =>
      new Contribute(w, t, r, ids),
    deps: [FundWorkspace, FundTripReader, ExchangeRateProvider, IdGenerator],
  },
  {
    provide: DeleteContribution,
    useFactory: (w: W) => new DeleteContribution(w),
    deps: [FundWorkspace],
  },
  { provide: SetFundClosed, useFactory: (w: W) => new SetFundClosed(w), deps: [FundWorkspace] },
  {
    provide: ConfirmContribution,
    useFactory: (w: W) => new ConfirmContribution(w),
    deps: [FundWorkspace],
  },
  {
    provide: SettleFundDeficit,
    useFactory: (w: W, t: FundTripReader, s: FundSpending, ids: IdGenerator, c: Clock) =>
      new SettleFundDeficit(w, t, s, ids, c),
    deps: [FundWorkspace, FundTripReader, FundSpending, IdGenerator, Clock],
  },
  {
    provide: GetFundOverviewQuery,
    useFactory: (w: W, t: FundTripReader, s: FundSpending) => new GetFundOverviewQuery(w, t, s),
    deps: [FundWorkspace, FundTripReader, FundSpending],
  },
  {
    provide: GetTripGroupsQuery,
    useFactory: (t: FundTripReader, l: LegacyFinancePayloadReader) => new GetTripGroupsQuery(t, l),
    deps: [FundTripReader, LegacyFinancePayloadReader],
  },
  {
    provide: FundBalanceQuery,
    useFactory: (w: W) => new WorkspaceFundBalanceQuery(w),
    deps: [FundWorkspace],
  },
  {
    provide: FundBalanceSource,
    useFactory: (q: FundBalanceQuery) => new WorkspaceFundBalanceSource(q),
    deps: [FundBalanceQuery],
  },
  {
    provide: FundMemberReferences,
    useFactory: (w: W) => new WorkspaceFundMemberReferences(w),
    deps: [FundWorkspace],
  },
  {
    provide: CopyTripFund,
    useFactory: (w: W, f: CommonFundRepository, ids: IdGenerator) =>
      new WorkspaceCopyTripFund(w, f, ids),
    deps: [FundWorkspace, CommonFundRepository, IdGenerator],
  },
];

import { deviceOnly, type ProviderDecorator } from '@/shared/infrastructure/provider-decorator';
import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { ActivityLog } from '@/shared/kernel/application/activity-log';
import { Clock } from '@/shared/kernel/application/clock';
import { ExchangeRateProvider } from '@/shared/kernel/application/exchange-rate-provider';
import { FileStorage } from '@/shared/kernel/application/file-storage';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import {
  ResetTripExchangeRates,
  SetTripExchangeRates,
} from './application/exchange-rate.use-cases';
import { BalanceRouteSummaryReader } from './application/balance-route-summary-reader';
import { ExpenseRecorder } from './application/expense-recorder';
import { ExpenseSource } from './application/expense-source';
import {
  FinanceTripReader,
  PaymentRepository,
  PaymentsMigrationLog,
  TripExchangeRatesRepository,
} from './application/finance-ports';
import { FundBalanceSource } from './application/fund-balance-source';
import { CopyTripFund, FundMemberReferences } from './application/fund-contracts';
import { GetTripBalanceQuery } from './application/get-trip-balance.query';
import { LegacyFinancePayloadReader } from './application/legacy-finance-payload-reader';
import { DeletePayment, GetPaymentReceipt, RegisterPayment } from './application/payment.use-cases';
import { PaymentsWorkspace } from './application/payments-workspace';
import {
  CopyTripFinance,
  GetFinanceSummariesQuery,
  HasMemberFinanceReferencesQuery,
} from './application/trip-finance.contracts';
import { ExportTripFinance, RestoreTripFinance } from './application/trip-finance-portability';
import {
  WorkspaceCopyTripFinance,
  WorkspaceGetFinanceSummariesQuery,
  WorkspaceHasMemberFinanceReferencesQuery,
} from './application/trip-finance.use-cases';
import { FINANCE_FUND_PROVIDERS } from './finance-fund.providers';
import { PlanningBalanceRouteSummaryReader } from './infrastructure/acl/planning-balance-route-summary-reader';
import { BookingsExpenseRecorder } from './infrastructure/acl/bookings-expense-recorder';
import { BookingsExpenseSource } from './infrastructure/acl/bookings-expense-source';
import { PendingPayloadFinanceReader } from './infrastructure/acl/pending-payload-finance-reader';
import { TripsFinanceTripReader } from './infrastructure/acl/trips-finance-trip-reader';
import {
  DexieExchangeRateProvider,
  DexieTripExchangeRatesRepository,
} from './infrastructure/dexie/dexie-exchange-rate-provider';
import { DexiePaymentRepository } from './infrastructure/dexie/dexie-payment-repository';
import { DexiePaymentsMigrationLog } from './infrastructure/dexie/dexie-payments-migration-log';
import {
  RepositoryExportTripFinance,
  RepositoryRestoreTripFinance,
} from './infrastructure/dexie/dexie-trip-finance-portability';

/**
 * Composición DI de finance (S06 fase 2). Va en el inyector diferido del shell (ADR-023).
 * Incluye `FINANCE_FUND_PROVIDERS` con `FundBalanceSource`, `FundMemberReferences` y `CopyTripFund`.
 */
export function provideFinanceFeature(
  decorate: ProviderDecorator = deviceOnly,
): EnvironmentProviders {
  return makeEnvironmentProviders(
    decorate([
      { provide: ExpenseSource, useClass: BookingsExpenseSource },
      { provide: ExpenseRecorder, useClass: BookingsExpenseRecorder },
      { provide: BalanceRouteSummaryReader, useClass: PlanningBalanceRouteSummaryReader },
      { provide: LegacyFinancePayloadReader, useClass: PendingPayloadFinanceReader },
      { provide: FinanceTripReader, useClass: TripsFinanceTripReader },
      { provide: PaymentRepository, useClass: DexiePaymentRepository },
      { provide: PaymentsMigrationLog, useClass: DexiePaymentsMigrationLog },
      { provide: TripExchangeRatesRepository, useClass: DexieTripExchangeRatesRepository },
      { provide: ExchangeRateProvider, useClass: DexieExchangeRateProvider },
      {
        provide: PaymentsWorkspace,
        useFactory: (
          p: PaymentRepository,
          l: LegacyFinancePayloadReader,
          m: PaymentsMigrationLog,
          f: FileStorage,
          ids: IdGenerator,
          tx: TransactionRunner,
          c: Clock,
        ) => new PaymentsWorkspace(p, l, m, f, ids, tx, c),
        deps: [
          PaymentRepository,
          LegacyFinancePayloadReader,
          PaymentsMigrationLog,
          FileStorage,
          IdGenerator,
          TransactionRunner,
          Clock,
        ],
      },
      {
        provide: GetTripBalanceQuery,
        useFactory: (
          t: FinanceTripReader,
          e: ExpenseSource,
          w: PaymentsWorkspace,
          r: ExchangeRateProvider,
          fb: FundBalanceSource,
        ) => new GetTripBalanceQuery(t, e, w, r, fb),
        deps: [
          FinanceTripReader,
          ExpenseSource,
          PaymentsWorkspace,
          ExchangeRateProvider,
          FundBalanceSource,
        ],
      },
      {
        provide: RegisterPayment,
        useFactory: (
          t: FinanceTripReader,
          w: PaymentsWorkspace,
          p: PaymentRepository,
          r: ExchangeRateProvider,
          f: FileStorage,
          ids: IdGenerator,
          tx: TransactionRunner,
          c: Clock,
          a: ActivityLog,
        ) => new RegisterPayment(t, w, p, r, f, ids, tx, c, a),
        deps: [
          FinanceTripReader,
          PaymentsWorkspace,
          PaymentRepository,
          ExchangeRateProvider,
          FileStorage,
          IdGenerator,
          TransactionRunner,
          Clock,
          ActivityLog,
        ],
      },
      {
        provide: DeletePayment,
        useFactory: (
          w: PaymentsWorkspace,
          p: PaymentRepository,
          f: FileStorage,
          tx: TransactionRunner,
          a: ActivityLog,
        ) => new DeletePayment(w, p, f, tx, a),
        deps: [PaymentsWorkspace, PaymentRepository, FileStorage, TransactionRunner, ActivityLog],
      },
      {
        provide: GetPaymentReceipt,
        useFactory: (f: FileStorage) => new GetPaymentReceipt(f),
        deps: [FileStorage],
      },
      {
        provide: SetTripExchangeRates,
        useFactory: (
          t: FinanceTripReader,
          r: TripExchangeRatesRepository,
          c: Clock,
          a: ActivityLog,
        ) => new SetTripExchangeRates(t, r, c, a),
        deps: [FinanceTripReader, TripExchangeRatesRepository, Clock, ActivityLog],
      },
      {
        provide: ResetTripExchangeRates,
        useFactory: (r: TripExchangeRatesRepository, a: ActivityLog) =>
          new ResetTripExchangeRates(r, a),
        deps: [TripExchangeRatesRepository, ActivityLog],
      },
      // Fondo común (TV1-036): lo compone la sesión finance-fondo en su propio archivo.
      ...FINANCE_FUND_PROVIDERS,
      {
        provide: HasMemberFinanceReferencesQuery,
        useFactory: (w: PaymentsWorkspace, f: FundMemberReferences) =>
          new WorkspaceHasMemberFinanceReferencesQuery(w, f),
        deps: [PaymentsWorkspace, FundMemberReferences],
      },
      {
        provide: CopyTripFinance,
        useFactory: (
          p: PaymentRepository,
          r: TripExchangeRatesRepository,
          m: PaymentsMigrationLog,
          f: FileStorage,
          ids: IdGenerator,
          c: Clock,
          cf: CopyTripFund,
        ) => new WorkspaceCopyTripFinance(p, r, m, f, ids, c, cf),
        deps: [
          PaymentRepository,
          TripExchangeRatesRepository,
          PaymentsMigrationLog,
          FileStorage,
          IdGenerator,
          Clock,
          CopyTripFund,
        ],
      },
      {
        provide: GetFinanceSummariesQuery,
        useFactory: (q: GetTripBalanceQuery) => new WorkspaceGetFinanceSummariesQuery(q),
        deps: [GetTripBalanceQuery],
      },
      { provide: ExportTripFinance, useClass: RepositoryExportTripFinance },
      { provide: RestoreTripFinance, useClass: RepositoryRestoreTripFinance },
    ]),
  );
}

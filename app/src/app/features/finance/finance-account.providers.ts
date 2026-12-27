import { AccountApi } from '@/shared/infrastructure/http/account-api';
import { AccountFiles } from '@/shared/infrastructure/http/account-files';
import {
  commandRoute,
  portRoute,
  viewRoute,
  withAccount,
  type FeatureAccount,
} from '@/shared/infrastructure/http/account-routing';
import { Clock } from '@/shared/kernel/application/clock';
import {
  ResetTripExchangeRates,
  SetTripExchangeRates,
} from './application/exchange-rate.use-cases';
import { PaymentRepository, TripExchangeRatesRepository } from './application/finance-ports';
import { CopyTripFund } from './application/fund-contracts';
import { CommonFundRepository } from './application/fund-ports';
import {
  ConfirmContribution,
  Contribute,
  DeleteContribution,
  GetFundOverviewQuery,
  SetFundClosed,
  SettleFundDeficit,
} from './application/fund.use-cases';
import { GetTripBalanceQuery } from './application/get-trip-balance.query';
import { LegacyFinancePayloadReader } from './application/legacy-finance-payload-reader';
import { DeletePayment, GetPaymentReceipt, RegisterPayment } from './application/payment.use-cases';
import { CopyTripFinance, GetFinanceSummariesQuery } from './application/trip-finance.contracts';
import { AccountFinanceApi } from './infrastructure/http/account-finance-api';

/**
 * Balance, pagos, fondo y tasas de los viajes de la cuenta (TV2-011). Se componen en `core/shell/shell-features.providers.ts`. Los saldos se calculan
 * con el mismo código del dispositivo sobre los datos de la cuenta.
 */
export const FINANCE_ACCOUNT: FeatureAccount = {
  providers: [
    {
      provide: AccountFinanceApi,
      useFactory: (api: AccountApi, files: AccountFiles) => new AccountFinanceApi(api, files),
      deps: [AccountApi, AccountFiles],
    },
  ],
  routes: [
    portRoute(PaymentRepository, (c) => ({
      listByTrip: (tripId) => c.get(AccountFinanceApi).listPayments(tripId),
    })),
    portRoute(CommonFundRepository, (c) => ({
      get: (tripId) => c.get(AccountFinanceApi).fund(tripId),
    })),
    portRoute(TripExchangeRatesRepository, (c) => ({
      get: (tripId) => c.get(AccountFinanceApi).tripRates(tripId),
    })),
    // Un viaje subido conserva su id: leer aquí sus datos antiguos duplicaría pagos y aportes.
    portRoute(LegacyFinancePayloadReader, () => ({ read: async () => null })),
    viewRoute(
      GetTripBalanceQuery,
      (c) => (tripId) =>
        c.get(AccountFinanceApi).shown('balance', tripId, () => c.local.execute(tripId)),
    ),
    viewRoute(
      GetFundOverviewQuery,
      (c) => (tripId) =>
        c.get(AccountFinanceApi).shown('fund', tripId, () => c.local.execute(tripId)),
    ),
    viewRoute(
      GetPaymentReceipt,
      (c) => (tripId, fileId) => c.get(AccountFiles).read(tripId, fileId),
    ),
    commandRoute(RegisterPayment, (c) => (i) => c.get(AccountFinanceApi).register(i)),
    commandRoute(
      DeletePayment,
      (c) => (tripId, id) => c.get(AccountFinanceApi).deletePayment(tripId, id),
    ),
    commandRoute(Contribute, (c) => (i) => c.get(AccountFinanceApi).contribute(i)),
    commandRoute(ConfirmContribution, (c) => (i) => c.get(AccountFinanceApi).confirm(i)),
    commandRoute(DeleteContribution, (c) => (i) => c.get(AccountFinanceApi).deleteContribution(i)),
    commandRoute(SetFundClosed, (c) => (i) => c.get(AccountFinanceApi).setClosed(i)),
    commandRoute(
      SettleFundDeficit,
      (c) => (i) => c.get(AccountFinanceApi).settleDeficit(i, c.get(Clock).today()),
    ),
    commandRoute(SetTripExchangeRates, (c) => (i) => c.get(AccountFinanceApi).setRates(i)),
    commandRoute(ResetTripExchangeRates, (c) => (id) => c.get(AccountFinanceApi).resetRates(id)),
  ],
  // El resumen del inicio no es un balance revisado por la persona: no guarda su revisión.
  unrouted: [GetFinanceSummariesQuery, CopyTripFinance, CopyTripFund],
};

export const withFinanceAccount = withAccount(FINANCE_ACCOUNT);

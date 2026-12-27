import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type { AccountApi } from '@/shared/infrastructure/http/account-api';
import type { ErrorContext } from '@/shared/infrastructure/http/account-errors';
import { FILE_PROBLEMS, type AccountFiles } from '@/shared/infrastructure/http/account-files';
import { apiMetadata, known, toFileRef } from '@/shared/infrastructure/http/api-mapping';
import {
  RECEIPT_MAX_BYTES,
  receiptNameFor,
  sniffReceiptMime,
} from '@/shared/kernel/application/receipt-validation';
import { LastSeen } from '@/shared/infrastructure/http/last-seen';
import type { Schemas } from '@/shared/infrastructure/http/traveler-api';
import type { SetTripExchangeRates } from '../../application/exchange-rate.use-cases';
import { FINANCE_ERRORS } from '../../application/finance-errors';
import type { TripExchangeRates } from '../../application/finance-ports';
import {
  FUND_APP_ERRORS,
  type ConfirmContribution,
  type Contribute,
  type DeleteContribution,
  type SetFundClosed,
  type SettleFundDeficit,
} from '../../application/fund.use-cases';
import type { DeletePayment, RegisterPayment } from '../../application/payment.use-cases';
import type { CommonFund } from '../../domain/common-fund';
import {
  CONTRIBUTION_ORIGINS,
  createContribution,
  type Contribution,
  type ContributionId,
} from '../../domain/contribution';
import { parseDecimalRateToFraction, tableInForce, type TripRates } from '../../domain/exchange';
import {
  CONTRIBUTION_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_TYPES,
} from '../../domain/finance-vocabulary';
import {
  isPaymentMethod,
  PAYMENT_ERRORS,
  type Payment,
  type PaymentId,
} from '../../domain/payment';

type Input<T extends { execute(...args: never[]): unknown }> = Parameters<T['execute']>[0];

const FINANCE: ErrorContext = {
  conflict: FINANCE_ERRORS.conflict,
  missing: FINANCE_ERRORS.paymentNotFound,
  codes: { ...FILE_PROBLEMS, BALANCE_CHANGED: FINANCE_ERRORS.conflict },
};
const FUND: ErrorContext = {
  conflict: FUND_APP_ERRORS.conflict,
  missing: FUND_APP_ERRORS.conflict,
  codes: { BALANCE_CHANGED: FUND_APP_ERRORS.conflict },
};

const balanceNotSeen = () =>
  domainError('ACCOUNT_BALANCE_NOT_SEEN', 'Revisa el balance actualizado antes de confirmar.');

const toPayment = (tripId: TripId, value: Schemas['Payment']): Payment => ({
  id: value.id as PaymentId,
  tripId,
  from: value.from as MemberId,
  to: value.to as MemberId,
  amount: value.amount,
  appliedRate: value.appliedRate,
  type: known(PAYMENT_TYPES, value.type, 'partial'),
  date: value.date as LocalDate,
  method: known(PAYMENT_METHODS, value.method, 'Otro'),
  notes: value.notes,
  receipt: toFileRef(value.receipt),
  receiptName: value.receiptName,
  recordedByMe: value.recordedByMe,
  meta: apiMetadata(value.version, value.createdAt),
});

const toContribution = (value: Schemas['Contribution']): Contribution => ({
  id: value.id as ContributionId,
  memberId: value.memberId as MemberId,
  amount: value.amount,
  amountEur: value.amountEur,
  appliedRate: value.appliedRate,
  date: value.date as LocalDate,
  method: value.method,
  notes: value.notes,
  status: known(CONTRIBUTION_STATUSES, value.status, 'pending'),
  origin: known(CONTRIBUTION_ORIGINS, value.origin, 'manual'),
  legacyId: null,
  recordedByMe: value.recordedByMe,
});

const toFund = (tripId: TripId, value: Schemas['CommonFund']): CommonFund => ({
  tripId,
  closed: value.closed,
  contributions: value.contributions.map(toContribution),
  legacyImport: null,
  meta: apiMetadata(value.version ?? 0),
});

const toRates = (tripId: TripId, value: Schemas['ExchangeRates']): TripExchangeRates => ({
  tripId,
  rates: value.overrides,
  meta: apiMetadata(value.version ?? 0),
});

/** Pagos, fondo común y tasas de los viajes de la cuenta. */
export class AccountFinanceApi {
  private readonly payments = new LastSeen<Payment>();
  private readonly funds = new LastSeen<CommonFund>();
  private readonly rates = new LastSeen<TripExchangeRates>();
  /** Revisión que la persona ha tenido delante, por viaje y pantalla: ver el fondo no revisa los saldos. */
  private readonly revisions = new Map<string, string>();

  constructor(
    private readonly api: AccountApi,
    private readonly files: AccountFiles,
  ) {}

  // ------------------------------------------------------------ lecturas

  async listPayments(tripId: TripId): Promise<readonly Payment[]> {
    const values = await this.api.query(tripId, () =>
      this.api.readAll('/trips/{tripId}/payments', { path: { tripId } }),
    );
    return values
      .map((value) => this.payments.note(value.id, value.version, toPayment(tripId, value)))
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.meta.createdAt.localeCompare(b.meta.createdAt) ||
          a.id.localeCompare(b.id),
      );
  }

  /** `null` si nadie ha creado el fondo todavía, como en el dispositivo. */
  async fund(tripId: TripId): Promise<CommonFund | null> {
    const fund = await this.api.query(tripId, () => this.loadFund(tripId));
    return fund.meta.version > 0 ? fund : null;
  }

  /** `null` si el viaje usa la tabla de referencia. */
  async tripRates(tripId: TripId): Promise<TripExchangeRates | null> {
    const rates = await this.api.query(tripId, () => this.loadRates(tripId));
    return Object.keys(rates.rates).length > 0 ? rates : null;
  }

  /**
   * Muestra un balance y recuerda su revisión, que es la que se envía al pagar. Se lee **antes** que los
   * datos: si algo cambia entre medias, el servidor rechaza el pago en vez de darlo por revisado.
   */
  async shown<T>(
    screen: 'balance' | 'fund',
    tripId: TripId,
    view: () => Promise<T | null>,
  ): Promise<T | null> {
    let balanceRevision: string;
    try {
      ({ balanceRevision } = await this.api.query(tripId, () =>
        this.api.read('/trips/{tripId}/balance', { path: { tripId } }),
      ));
    } catch (cause) {
      // De la copia se puede ver, pero no cuenta como visto: no se podrá pagar con ello (TV2-022).
      if (this.api.copying()) return view();
      throw cause;
    }
    this.api.readAfresh(tripId);
    const value = await view();
    if (value) this.revisions.set(`${screen} ${tripId}`, balanceRevision);
    return value;
  }

  // ------------------------------------------------------------ pagos

  register: RegisterPayment['execute'] = async ({ tripId, payment, receipt }) => {
    if (payment.from === payment.to) return err(PAYMENT_ERRORS.sameMember());
    if (payment.amount.amountMinor <= 0) return err(PAYMENT_ERRORS.notPositive());
    const { method } = payment;
    if (!isPaymentMethod(method)) return err(PAYMENT_ERRORS.method());
    const balanceRevision = this.revisions.get(`balance ${tripId}`);
    if (!balanceRevision) return err(balanceNotSeen());
    let attached: { receiptFileId?: string; receiptName?: string } = {};
    if (receipt) {
      if (receipt.file.size > RECEIPT_MAX_BYTES) return err(FINANCE_ERRORS.receiptTooLarge());
      const mime = await sniffReceiptMime(receipt.file).catch(() => null);
      if (!mime) return err(FINANCE_ERRORS.receiptType());
      const sent = await this.files.upload(tripId, 'payment-receipt', receipt.file);
      if (!sent.ok) return sent;
      attached = {
        receiptFileId: sent.value.fileId,
        receiptName: receiptNameFor(receipt.name, sent.value.mimeType),
      };
    }
    const saved = await this.api.command(tripId, FINANCE, async () => {
      const { data } = await this.api.create('/trips/{tripId}/payments', 1, ([id]) => ({
        path: { tripId },
        body: { id, balanceRevision, ...payment, method, notes: payment.notes.trim(), ...attached },
      }));
      return ok(this.payments.note(data.id, data.version, toPayment(tripId, data)));
    });
    // Si el recibo ya no vale, el siguiente intento lo envía otra vez.
    const worn = !saved.ok && saved.error.code === 'ACCOUNT_FILE_REJECTED';
    if (receipt && (saved.ok || worn)) this.files.forget(receipt.file);
    return saved;
  };

  deletePayment: DeletePayment['execute'] = (tripId, paymentId) =>
    this.api.command(tripId, FINANCE, async () => {
      const path = { tripId, paymentId };
      const { value } = await this.payments.require(paymentId, async () => {
        const data = await this.api.read('/trips/{tripId}/payments/{paymentId}', { path });
        this.payments.note(data.id, data.version, toPayment(tripId, data));
      });
      await this.api.change('delete', '/trips/{tripId}/payments/{paymentId}', {
        path,
        version: value.meta.version,
      });
      this.payments.forget(paymentId);
      return ok(value);
    });

  // ------------------------------------------------------------ fondo común

  contribute: Contribute['execute'] = async (input) => {
    const { tripId, memberId, amount, date } = input;
    const valid = createContribution({ ...input, id: 'nueva' as ContributionId });
    if (!valid.ok) return valid;
    const { method, notes } = valid.value;
    return this.api.command(tripId, FUND, async () => {
      const { version } = await this.seenFund(tripId);
      const { data, ids } = await this.api.create(
        '/trips/{tripId}/common-fund/contributions',
        1,
        ([id]) => ({
          path: { tripId },
          version,
          body: { id, memberId, amount, date, method, notes },
        }),
      );
      this.noteFund(tripId, data);
      return ok(ids[0] as ContributionId);
    });
  };

  confirm = ({ tripId, contributionId }: Input<ConfirmContribution>) =>
    this.editFund(tripId, (version) =>
      this.api.change(
        'post',
        '/trips/{tripId}/common-fund/contributions/{contributionId}/confirm',
        { path: { tripId, contributionId }, version: version ?? 0 },
      ),
    );

  deleteContribution = ({ tripId, contributionId }: Input<DeleteContribution>) =>
    this.editFund(tripId, (version) =>
      this.api.change('delete', '/trips/{tripId}/common-fund/contributions/{contributionId}', {
        path: { tripId, contributionId },
        version: version ?? 0,
      }),
    );

  setClosed = ({ tripId, closed }: Input<SetFundClosed>) =>
    this.editFund(tripId, (version) =>
      this.api.change('put', '/trips/{tripId}/common-fund/closed', {
        path: { tripId },
        version,
        body: { closed },
      }),
    );

  settleDeficit = async (
    { tripId, mode }: Input<SettleFundDeficit>,
    date: LocalDate,
  ): Promise<Result<number, DomainError>> => {
    const balanceRevision = this.revisions.get(`fund ${tripId}`);
    if (!balanceRevision) return err(balanceNotSeen());
    return this.api.command(tripId, FUND, async () => {
      const { version, value: before } = await this.seenFund(tripId);
      const { data } = await this.api.create(
        '/trips/{tripId}/common-fund/settle-deficit',
        0,
        () => ({ path: { tripId }, version, body: { balanceRevision, mode, date } }),
      );
      const fund = this.noteFund(tripId, data);
      return ok(fund.contributions.length - before.contributions.length);
    });
  };

  // ------------------------------------------------------------ tasas

  setRates: SetTripExchangeRates['execute'] = async ({ tripId, rates, seenTable }) => {
    const entries = Object.entries(rates).map(
      ([currency, text]) => [currency, parseDecimalRateToFraction(text)] as const,
    );
    if (entries.length === 0 || entries.some(([, fraction]) => !fraction)) {
      return err(FINANCE_ERRORS.ratesInvalid());
    }
    return this.api.command(tripId, FINANCE, async () => {
      const { version, value: seen } = await this.seenRates(tripId);
      if (seenTable !== undefined && tableInForce(seen).version !== seenTable) {
        return err(FINANCE_ERRORS.conflict());
      }
      const data = await this.api.change('put', '/trips/{tripId}/exchange-rates', {
        path: { tripId },
        version,
        body: { rates: Object.fromEntries(entries) as TripRates },
      });
      return ok(this.noteRates(tripId, data));
    });
  };

  resetRates = (tripId: TripId): Promise<Result<void, DomainError>> =>
    this.api.command(tripId, FINANCE, async () => {
      const { version, value } = await this.seenRates(tripId);
      if (version === null || Object.keys(value.rates).length === 0) return ok(undefined);
      const data = await this.api.change('post', '/trips/{tripId}/exchange-rates/reset', {
        path: { tripId },
        version,
      });
      this.noteRates(tripId, data);
      return ok(undefined);
    });

  // ------------------------------------------------------------ apoyo

  private editFund(
    tripId: TripId,
    send: (version: number | null) => Promise<Schemas['CommonFund']>,
  ): Promise<Result<null, DomainError>> {
    return this.api.command(tripId, FUND, async () => {
      this.noteFund(tripId, await send((await this.seenFund(tripId)).version));
      return ok(null);
    });
  }

  private seenFund(tripId: TripId) {
    return this.funds.require(tripId, () => this.loadFund(tripId));
  }

  private seenRates(tripId: TripId) {
    return this.rates.require(tripId, () => this.loadRates(tripId));
  }

  private async loadFund(tripId: TripId): Promise<CommonFund> {
    return this.noteFund(
      tripId,
      await this.api.read('/trips/{tripId}/common-fund', { path: { tripId } }),
    );
  }

  private async loadRates(tripId: TripId): Promise<TripExchangeRates> {
    return this.noteRates(
      tripId,
      await this.api.read('/trips/{tripId}/exchange-rates', { path: { tripId } }),
    );
  }

  private noteFund(tripId: TripId, value: Schemas['CommonFund']): CommonFund {
    return this.funds.note(tripId, value.version, toFund(tripId, value));
  }

  private noteRates(tripId: TripId, value: Schemas['ExchangeRates']): TripExchangeRates {
    return this.rates.note(tripId, value.version, toRates(tripId, value));
  }
}

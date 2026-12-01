import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { ExchangeRateProvider } from '@/shared/kernel/application/exchange-rate-provider';
import { LEGACY_2026_11, type ExchangeRateTable } from '@/shared/kernel/domain/exchange-rates';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import { zeroMoney, type Money } from '@/shared/kernel/domain/money';
import type { ExpenseSource } from '../application/expense-source';
import type { TripExpenseSet } from '../domain/expense';
import type {
  FinanceTrip,
  FinanceTripReader,
  PaymentRepository,
  PaymentsMigration,
  PaymentsMigrationLog,
  TripExchangeRates,
  TripExchangeRatesRepository,
} from '../application/finance-ports';
import type { FundBalanceSnapshot, FundBalanceSource } from '../application/fund-balance-source';
import type {
  LegacyFinancePayload,
  LegacyFinancePayloadReader,
} from '../application/legacy-finance-payload-reader';
import { tripRateTable } from '../domain/exchange';
import type { Payment, PaymentId } from '../domain/payment';

export class InMemoryPaymentRepository implements PaymentRepository {
  readonly stored = new Map<PaymentId, Payment>();

  async get(id: PaymentId): Promise<Payment | null> {
    return this.stored.get(id) ?? null;
  }

  async listByTrip(tripId: TripId): Promise<readonly Payment[]> {
    return [...this.stored.values()]
      .filter((p) => p.tripId === tripId)
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.meta.createdAt.localeCompare(b.meta.createdAt) ||
          a.id.localeCompare(b.id),
      );
  }

  async save(payment: Payment): Promise<void> {
    const existing = this.stored.get(payment.id);
    if ((existing?.meta.version ?? 0) !== payment.meta.version - 1) {
      throw new ConcurrencyConflictError('Payment', payment.id);
    }
    this.stored.set(payment.id, payment);
  }

  async delete(id: PaymentId): Promise<void> {
    this.stored.delete(id);
  }
}

export class InMemoryTripExchangeRatesRepository implements TripExchangeRatesRepository {
  readonly stored = new Map<TripId, TripExchangeRates>();

  async get(tripId: TripId): Promise<TripExchangeRates | null> {
    return this.stored.get(tripId) ?? null;
  }

  async save(rates: TripExchangeRates): Promise<void> {
    const existing = this.stored.get(rates.tripId);
    if ((existing?.meta.version ?? 0) !== rates.meta.version - 1) {
      throw new ConcurrencyConflictError('TripExchangeRates', rates.tripId);
    }
    this.stored.set(rates.tripId, rates);
  }

  async delete(tripId: TripId): Promise<void> {
    this.stored.delete(tripId);
  }
}

export class InMemoryExchangeRateProvider implements ExchangeRateProvider {
  constructor(private readonly repo: TripExchangeRatesRepository) {}

  async forTrip(tripId: TripId): Promise<ExchangeRateTable> {
    const own = await this.repo.get(tripId);
    if (!own) return LEGACY_2026_11;
    return tripRateTable(`trip-${own.meta.version}`, own.rates) ?? LEGACY_2026_11;
  }
}

export class InMemoryPaymentsMigrationLog implements PaymentsMigrationLog {
  readonly entries = new Map<TripId, PaymentsMigration>();

  async find(tripId: TripId): Promise<PaymentsMigration | null> {
    return this.entries.get(tripId) ?? null;
  }

  async record(migration: PaymentsMigration): Promise<void> {
    this.entries.set(migration.tripId, migration);
  }
}

export class InMemoryFinanceTripReader implements FinanceTripReader {
  readonly trips = new Map<TripId, FinanceTrip>();

  async read(tripId: TripId): Promise<FinanceTrip | null> {
    return this.trips.get(tripId) ?? null;
  }
}

export class InMemoryExpenseSource implements ExpenseSource {
  readonly sets = new Map<TripId, TripExpenseSet>();

  async list(tripId: TripId): Promise<TripExpenseSet> {
    return this.sets.get(tripId) ?? { headcount: 0, expenses: [] };
  }
}

export class InMemoryLegacyFinancePayloadReader implements LegacyFinancePayloadReader {
  readonly payloads = new Map<TripId, LegacyFinancePayload>();

  async read(tripId: TripId): Promise<LegacyFinancePayload | null> {
    return this.payloads.get(tripId) ?? null;
  }
}

export class StubFundBalanceSource implements FundBalanceSource {
  readonly calls: { tripId: TripId; fundSpentEur: Money; memberOrder: readonly MemberId[] }[] = [];
  nextSnapshot:
    | ((
        tripId: TripId,
        fundSpentEur: Money,
        memberOrder: readonly MemberId[],
      ) => FundBalanceSnapshot)
    | null = null;

  async forTrip(
    tripId: TripId,
    fundSpentEur: Money,
    memberOrder: readonly MemberId[],
  ): Promise<FundBalanceSnapshot> {
    this.calls.push({ tripId, fundSpentEur, memberOrder });
    if (this.nextSnapshot) return this.nextSnapshot(tripId, fundSpentEur, memberOrder);
    return {
      contributedEur: zeroMoney('EUR'),
      spentEur: fundSpentEur,
      availableEur: { amountMinor: -fundSpentEur.amountMinor + 0, currency: 'EUR' },
      unallocatedDeficitEur: fundSpentEur.amountMinor > 0 ? fundSpentEur : zeroMoney('EUR'),
      closed: false,
      deficit: fundSpentEur.amountMinor > 0,
      imputed: [],
    };
  }
}

import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import { ExchangeRateProvider } from '@/shared/kernel/application/exchange-rate-provider';
import { LEGACY_2026_11, type ExchangeRateTable } from '@/shared/kernel/domain/exchange-rates';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import { ExpenseSource } from '../application/expense-source';
import {
  CommonFundRepository,
  FundTripReader,
  type FundTripContext,
  type FundTripMember,
} from '../application/fund-ports';
import {
  LegacyFinancePayloadReader,
  type LegacyFinancePayload,
} from '../application/legacy-finance-payload-reader';
import type { CommonFund } from '../domain/common-fund';
import type { Expense, TripExpenseSet } from '../domain/expense';

/** Doble en memoria de CommonFundRepository con la semántica del adaptador Dexie. */
export class InMemoryCommonFundRepository extends CommonFundRepository {
  readonly store = new Map<string, CommonFund>();
  failWrites = false;

  async get(tripId: TripId): Promise<CommonFund | null> {
    const fund = this.store.get(tripId);
    return fund ? structuredClone(fund) : null;
  }

  async save(fund: CommonFund): Promise<void> {
    if (this.failWrites) throw new DOMException('Cuota superada', 'QuotaExceededError');
    if ((this.store.get(fund.tripId)?.meta.version ?? 0) !== fund.meta.version - 1) {
      throw new ConcurrencyConflictError('CommonFund', fund.tripId);
    }
    this.store.set(fund.tripId, structuredClone(fund));
  }

  async delete(tripId: TripId): Promise<void> {
    this.store.delete(tripId);
  }
}

export class StubFundTripReader extends FundTripReader {
  readonly trips = new Map<string, FundTripContext>();

  async read(tripId: TripId): Promise<FundTripContext | null> {
    return this.trips.get(tripId) ?? null;
  }
}

export class StubLegacyFinancePayloadReader extends LegacyFinancePayloadReader {
  readonly payloads = new Map<string, LegacyFinancePayload>();

  async read(tripId: TripId): Promise<LegacyFinancePayload | null> {
    return this.payloads.get(tripId) ?? null;
  }
}

export class StubExpenseSource extends ExpenseSource {
  readonly sets = new Map<string, TripExpenseSet>();

  async list(tripId: TripId): Promise<TripExpenseSet> {
    return this.sets.get(tripId) ?? { headcount: 0, expenses: [] };
  }
}

export class StubExchangeRateProvider extends ExchangeRateProvider {
  table: ExchangeRateTable = LEGACY_2026_11;

  async forTrip(): Promise<ExchangeRateTable> {
    return this.table;
  }
}

export const fundUuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export function fundMember(
  n: number,
  name: string,
  status: FundTripMember['status'] = 'confirmed',
): FundTripMember {
  return { id: fundUuid(100 + n) as MemberId, name, color: '#22d3ee', status };
}

/** Gasto real pagado por el fondo, en EUR (para las pruebas). */
export function fundExpense(n: number, euros: number, kind: Expense['kind'] = 'actual'): Expense {
  return {
    itemId: fundUuid(600 + n) as Expense['itemId'],
    title: `Gasto ${n}`,
    category: 'food',
    amount: { amountMinor: Math.round(euros * 100), currency: 'EUR' },
    appliedRate: null,
    payer: { kind: 'fund' },
    participants: [],
    kind,
    legacyId: null,
  };
}

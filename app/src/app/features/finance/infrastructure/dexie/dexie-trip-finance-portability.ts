import { Injectable, inject } from '@angular/core';
import type {
  CommonFundRecord,
  PaymentRecord,
  TripExchangeRatesRecord,
} from '@/shared/infrastructure/db/finance-tables';
import { parseLegacyId, type TripId } from '@/shared/kernel/domain/ids';
import { parseInstant, type Instant } from '@/shared/kernel/domain/time';
import {
  PaymentRepository,
  PaymentsMigrationLog,
  TripExchangeRatesRepository,
  type PaymentsMigration,
  type TripExchangeRates,
} from '../../application/finance-ports';
import { CommonFundRepository } from '../../application/fund-ports';
import { LEGACY_FUND_SOURCE } from '../../application/legacy-fund-import';
import {
  ExportTripFinance,
  InvalidPortableFinanceError,
  PORTABLE_FINANCE_SCHEMA,
  RestoreTripFinance,
  type PortableCommonFundRecord,
  type PortablePaymentRecord,
  type PortablePaymentsMigration,
  type PortableTripExchangeRatesRecord,
  type PortableTripFinance,
} from '../../application/trip-finance-portability';
import type { CommonFund, FundLegacyImport } from '../../domain/common-fund';
import type { Payment } from '../../domain/payment';
import {
  COMMON_FUND_RECORD_SCHEMA,
  toCommonFund,
  toCommonFundRecord,
} from './dexie-common-fund-repository';
import {
  FINANCE_RECORD_SCHEMA,
  toPayment,
  toPaymentRecord,
  toTripExchangeRates,
  toTripExchangeRatesRecord,
} from './finance-record-mappers';

const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);

const portablePayment = (payment: Payment): PortablePaymentRecord => {
  const r = toPaymentRecord(payment);
  const { receipt: _receipt, legacyId: _legacyId, ...data } = r.data as Record<string, unknown>;
  void _receipt;
  void _legacyId;
  return {
    id: r.id,
    legacyId: payment.legacyId ?? null,
    receipt: payment.receipt ? { ...payment.receipt } : null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    data,
  };
};

const portableRates = (rates: TripExchangeRates): PortableTripExchangeRatesRecord => {
  const r = toTripExchangeRatesRecord(rates);
  return { createdAt: r.createdAt, updatedAt: r.updatedAt, data: r.data };
};

const portableFund = (fund: CommonFund): PortableCommonFundRecord => {
  const r = toCommonFundRecord(fund);
  return { createdAt: r.createdAt, updatedAt: r.updatedAt, data: r.data };
};

const portableMigration = (m: PaymentsMigration): PortablePaymentsMigration => ({
  id: m.id,
  appliedAt: m.appliedAt,
  checksum: m.checksum,
  counts: { ...m.counts },
  idMap: { ...m.idMap },
});

function validLegacyImport(imp: FundLegacyImport | null): boolean {
  if (imp === null) return true;
  if (
    typeof imp !== 'object' ||
    imp.sourceKey !== LEGACY_FUND_SOURCE ||
    typeof imp.checksum !== 'string' ||
    !Number.isSafeInteger(imp.contributions) ||
    imp.contributions < 0 ||
    parseInstant(String(imp.at ?? '')) === null
  ) {
    return false;
  }
  if (imp.orphans !== undefined) {
    const o = imp.orphans;
    if (
      typeof o !== 'object' ||
      o === null ||
      !Number.isSafeInteger(o.count) ||
      o.count < 0 ||
      o.amountEur?.currency !== 'EUR' ||
      !Number.isSafeInteger(o.amountEur?.amountMinor) ||
      o.amountEur.amountMinor < 0
    ) {
      return false;
    }
  }
  return true;
}

function migrationOf(tripId: TripId, raw: PortablePaymentsMigration): PaymentsMigration | null {
  const appliedAt = parseInstant(String(raw?.appliedAt ?? ''));
  if (!appliedAt || typeof raw.id !== 'string' || raw.id === '') return null;
  if (typeof raw.checksum !== 'string') return null;
  const counts: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw.counts ?? {})) {
    if (UNSAFE.has(k) || !Number.isSafeInteger(v)) return null;
    counts[k] = v;
  }
  const idMap: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw.idMap ?? {})) {
    if (UNSAFE.has(k) || typeof v !== 'string') return null;
    idMap[k] = v;
  }
  return { id: raw.id, tripId, appliedAt, checksum: raw.checksum, counts, idMap };
}

interface Rehydrated {
  readonly payments: readonly Payment[];
  readonly rates: TripExchangeRates | null;
  readonly fund: CommonFund | null;
  readonly migration: PaymentsMigration | null;
  readonly skipped: number;
}

/** Valida con los mappers de registro (los mismos que al leer de IndexedDB). */
function rehydrate(tripId: TripId, data: PortableTripFinance): Rehydrated {
  const rawPayments = Array.isArray(data.payments) ? data.payments : [];
  if (data.schema !== PORTABLE_FINANCE_SCHEMA) {
    return {
      payments: [],
      rates: null,
      fund: null,
      migration: null,
      skipped:
        rawPayments.length +
        (data.exchangeRates ? 1 : 0) +
        (data.commonFund ? 1 : 0) +
        (data.paymentsMigration ? 1 : 0),
    };
  }
  let skipped = 0;
  const seen = new Set<string>();
  const payments: Payment[] = [];
  for (const raw of rawPayments) {
    const legacyId = raw?.legacyId ? parseLegacyId(String(raw.legacyId)) : null;
    const receipt = raw?.receipt ?? null;
    const rawData = raw?.data ?? {};
    const receiptName = receipt
      ? typeof rawData['receiptName'] === 'string'
        ? rawData['receiptName']
        : ''
      : '';
    const record: PaymentRecord = {
      id: String(raw?.id ?? ''),
      tripId,
      schemaVersion: FINANCE_RECORD_SCHEMA,
      version: 1,
      createdAt: String(raw?.createdAt ?? '') as Instant,
      updatedAt: String(raw?.updatedAt ?? '') as Instant,
      data: {
        ...rawData,
        receipt,
        receiptName,
        ...(legacyId ? { legacyId } : {}),
      },
    };
    const payment = seen.has(record.id) ? null : toPayment(record);
    if (!payment) {
      skipped += 1;
      continue;
    }
    seen.add(payment.id);
    payments.push(payment);
  }
  let rates: TripExchangeRates | null = null;
  if (data.exchangeRates) {
    const record: TripExchangeRatesRecord = {
      tripId,
      schemaVersion: FINANCE_RECORD_SCHEMA,
      version: 1,
      createdAt: String(data.exchangeRates.createdAt ?? '') as Instant,
      updatedAt: String(data.exchangeRates.updatedAt ?? '') as Instant,
      data: { ...(data.exchangeRates.data ?? {}) },
    };
    rates = toTripExchangeRates(record);
    if (!rates) skipped += 1;
  }
  let fund: CommonFund | null = null;
  if (data.commonFund) {
    const record: CommonFundRecord = {
      tripId,
      schemaVersion: COMMON_FUND_RECORD_SCHEMA,
      version: 1,
      createdAt: String(data.commonFund.createdAt ?? '') as Instant,
      updatedAt: String(data.commonFund.updatedAt ?? '') as Instant,
      data: { ...(data.commonFund.data ?? {}) },
    };
    const parsed = toCommonFund(record);
    const uniqueContribs =
      !!parsed &&
      new Set(parsed.contributions.map((c) => c.id)).size === parsed.contributions.length;
    if (parsed && uniqueContribs && validLegacyImport(parsed.legacyImport)) {
      fund = parsed;
    } else {
      skipped += 1;
    }
  }
  let migration: PaymentsMigration | null = null;
  if (data.paymentsMigration) {
    migration = migrationOf(tripId, data.paymentsMigration);
    if (!migration) skipped += 1;
  }
  return { payments, rates, fund, migration, skipped };
}

const portable = (r: Rehydrated): PortableTripFinance => ({
  schema: PORTABLE_FINANCE_SCHEMA,
  payments: r.payments.map(portablePayment),
  exchangeRates: r.rates ? portableRates(r.rates) : null,
  commonFund: r.fund ? portableFund(r.fund) : null,
  paymentsMigration: r.migration ? portableMigration(r.migration) : null,
});

/** Adaptador de `ExportTripFinance` sobre los repositorios de pagos, tasas, fondo y marca. */
@Injectable()
export class RepositoryExportTripFinance extends ExportTripFinance {
  private readonly payments = inject(PaymentRepository);
  private readonly rates = inject(TripExchangeRatesRepository);
  private readonly funds = inject(CommonFundRepository);
  private readonly migrations = inject(PaymentsMigrationLog);

  async execute(tripId: TripId): Promise<PortableTripFinance | null> {
    const [payments, rates, fund, migration] = await Promise.all([
      this.payments.listByTrip(tripId),
      this.rates.get(tripId),
      this.funds.get(tripId),
      this.migrations.find(tripId),
    ]);
    if (payments.length === 0 && !rates && !fund && !migration) return null;
    return portable({ payments, rates, fund, migration, skipped: 0 });
  }
}

/** Adaptador de `RestoreTripFinance`: valida con los mappers y escribe con `version: 1`. */
@Injectable()
export class RepositoryRestoreTripFinance extends RestoreTripFinance {
  private readonly payments = inject(PaymentRepository);
  private readonly rates = inject(TripExchangeRatesRepository);
  private readonly funds = inject(CommonFundRepository);
  private readonly migrations = inject(PaymentsMigrationLog);

  conform(
    tripId: TripId,
    data: PortableTripFinance,
  ): { readonly data: PortableTripFinance | null; readonly skipped: number } {
    const r = rehydrate(tripId, data);
    const empty = r.payments.length === 0 && !r.rates && !r.fund && !r.migration;
    return { data: empty ? null : portable(r), skipped: r.skipped };
  }

  async execute(tripId: TripId, data: PortableTripFinance): Promise<void> {
    const r = rehydrate(tripId, data);
    if (r.skipped > 0) {
      throw new InvalidPortableFinanceError(`${r.skipped} registros de finanzas no válidos`);
    }
    if (r.rates) await this.rates.save(r.rates);
    for (const payment of r.payments) await this.payments.save(payment);
    if (r.fund) await this.funds.save(r.fund);
    if (r.migration) await this.migrations.record(r.migration);
  }
}

import type {
  PaymentRecord,
  TripExchangeRatesRecord,
} from '@/shared/infrastructure/db/finance-tables';
import { isCurrency } from '@/shared/kernel/domain/currency';
import { FILE_MIME_TYPES, type FileRef } from '@/shared/kernel/domain/file-ref';
import { isUuid } from '@/shared/kernel/domain/id';
import type { FileId, LegacyId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import { parseInstant, parseLocalDate } from '@/shared/kernel/domain/time';
import type { TripExchangeRates } from '../../application/finance-ports';
import { CALCULATION_CURRENCY, parseRateFraction } from '../../domain/exchange';
import { PAYMENT_METHODS, PAYMENT_TYPES } from '../../domain/finance-vocabulary';
import type { Payment, PaymentId } from '../../domain/payment';

export const FINANCE_RECORD_SCHEMA = 1;

const metaOf = (r: { createdAt: string; updatedAt: string; version: number }) => {
  const createdAt = parseInstant(String(r.createdAt ?? ''));
  const updatedAt = parseInstant(String(r.updatedAt ?? ''));
  return createdAt && updatedAt && Number.isSafeInteger(r.version) && r.version >= 1
    ? { createdAt, updatedAt, version: r.version }
    : null;
};

type PaymentData = Omit<Payment, 'id' | 'tripId' | 'legacyId' | 'meta'>;

export function toPaymentRecord(payment: Payment): PaymentRecord {
  const { id, tripId, legacyId, meta, ...data } = payment;
  return {
    id,
    tripId,
    schemaVersion: FINANCE_RECORD_SCHEMA,
    version: meta.version,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    data: structuredClone({
      ...data,
      ...(legacyId ? { legacyId } : {}),
    }) as unknown as Readonly<Record<string, unknown>>,
  };
}

function validFileRef(raw: unknown): raw is FileRef {
  const r = raw as Partial<FileRef> | null;
  return (
    !!r &&
    typeof r.fileId === 'string' &&
    isUuid(r.fileId) &&
    typeof r.mimeType === 'string' &&
    (FILE_MIME_TYPES as readonly string[]).includes(r.mimeType) &&
    Number.isSafeInteger(r.sizeBytes) &&
    (r.sizeBytes ?? -1) >= 0
  );
}

/** Ilegible → `null`, sin borrar ni reescribir el registro. */
export function toPayment(record: PaymentRecord): Payment | null {
  const meta = metaOf(record);
  const d = record.data as unknown as (PaymentData & { legacyId?: LegacyId }) | undefined;
  if (record.schemaVersion !== FINANCE_RECORD_SCHEMA || !meta || !d) return null;
  try {
    const valid =
      isUuid(record.id) &&
      isUuid(record.tripId) &&
      isUuid(d.from) &&
      isUuid(d.to) &&
      d.from !== d.to &&
      Number.isSafeInteger(d.amount?.amountMinor) &&
      d.amount.amountMinor > 0 &&
      isCurrency(d.amount.currency) &&
      !!d.appliedRate &&
      typeof d.appliedRate.tableVersion === 'string' &&
      d.appliedRate.from === d.amount.currency &&
      d.appliedRate.to === CALCULATION_CURRENCY &&
      parseRateFraction(String(d.appliedRate.rate ?? '')) !== null &&
      (PAYMENT_TYPES as readonly string[]).includes(d.type) &&
      parseLocalDate(String(d.date ?? '')) !== null &&
      (PAYMENT_METHODS as readonly string[]).includes(d.method) &&
      typeof d.notes === 'string' &&
      (d.receipt === null || validFileRef(d.receipt)) &&
      typeof d.receiptName === 'string';
    if (!valid) return null;
    return {
      id: record.id as PaymentId,
      tripId: record.tripId as TripId,
      from: d.from as MemberId,
      to: d.to as MemberId,
      amount: { amountMinor: d.amount.amountMinor, currency: d.amount.currency },
      appliedRate: {
        tableVersion: d.appliedRate.tableVersion,
        from: d.appliedRate.from,
        to: d.appliedRate.to,
        rate: d.appliedRate.rate,
      },
      type: d.type,
      date: d.date,
      method: d.method,
      notes: d.notes,
      receipt: d.receipt
        ? {
            fileId: d.receipt.fileId as FileId,
            mimeType: d.receipt.mimeType,
            sizeBytes: d.receipt.sizeBytes,
          }
        : null,
      receiptName: d.receiptName,
      ...(d.legacyId ? { legacyId: d.legacyId } : {}),
      meta,
    };
  } catch {
    return null;
  }
}

export function toTripExchangeRatesRecord(rates: TripExchangeRates): TripExchangeRatesRecord {
  const { tripId, meta, ...data } = rates;
  return {
    tripId,
    schemaVersion: FINANCE_RECORD_SCHEMA,
    version: meta.version,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    data: structuredClone(data) as unknown as Readonly<Record<string, unknown>>,
  };
}

export function toTripExchangeRates(record: TripExchangeRatesRecord): TripExchangeRates | null {
  const meta = metaOf(record);
  const d = record.data as unknown as Pick<TripExchangeRates, 'rates'> | undefined;
  if (record.schemaVersion !== FINANCE_RECORD_SCHEMA || !meta || !d || !isUuid(record.tripId)) {
    return null;
  }
  const usd = d.rates?.USD;
  const cop = d.rates?.COP;
  if (
    typeof usd !== 'string' ||
    typeof cop !== 'string' ||
    !parseRateFraction(usd) ||
    !parseRateFraction(cop)
  ) {
    return null;
  }
  return {
    tripId: record.tripId as TripId,
    rates: { USD: usd, COP: cop },
    meta,
  };
}

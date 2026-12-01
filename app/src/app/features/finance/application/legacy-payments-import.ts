import { parseCurrency } from '@/shared/kernel/domain/currency';
import { LEGACY_2026_11 } from '@/shared/kernel/domain/exchange-rates';
import { FILE_MIME_TYPES, type FileMimeType, type FileRef } from '@/shared/kernel/domain/file-ref';
import { isUuid } from '@/shared/kernel/domain/id';
import { parseLegacyId, type MemberId, type TripId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal } from '@/shared/kernel/domain/money';
import { parseLocalDate, type Instant, type LocalDate } from '@/shared/kernel/domain/time';
import { CALCULATION_CURRENCY, rateBetween } from '../domain/exchange';
import { PAYMENT_METHODS, type PaymentMethod } from '../domain/finance-vocabulary';
import {
  createPayment,
  isPaymentMethod,
  RECEIPT_NAME_MAX,
  type Payment,
  type PaymentId,
} from '../domain/payment';
import type { LegacyFinancePayload, LegacyPayment } from './legacy-finance-payload-reader';

export const LEGACY_RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

function fnv1a(text: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

const hex = (n: number) => n.toString(16).padStart(8, '0');

export function paymentsChecksum(payments: readonly LegacyPayment[]): string {
  const text = JSON.stringify(payments) ?? '';
  return `fnv1a64:${hex(fnv1a(text, 0x811c9dc5))}${hex(fnv1a(text, 0x01000193))}`;
}

/**
 * Id V1 determinista de un pago legacy: mismo UUID antes y después de consumir el payload, para
 * que mostrar o borrar un pago antes de consumirlo sea coherente.
 */
export function legacyPaymentId(tripId: TripId, key: string): PaymentId {
  const seed = `payment:${tripId}:${key}`;
  const raw = [0x811c9dc5, 0x5bd1e995, 0x27d4eb2f, 0x165667b1]
    .map((s) => hex(fnv1a(seed, s)))
    .join('');
  const variant = ((parseInt(raw[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-8${raw.slice(13, 16)}-${variant}${raw.slice(17, 20)}-${raw.slice(20, 32)}` as PaymentId;
}

/** Decodifica un data URL de recibo legacy (imagen o PDF, ≤ 5 MB, D-27). `null` si no cumple. */
export function decodeLegacyReceipt(
  dataUrl: string,
): { readonly mimeType: FileMimeType; readonly blob: Blob } | null {
  const match = /^data:([\w/+.-]+);base64,(.*)$/s.exec(dataUrl.trim());
  if (!match) return null;
  const mimeType = match[1]!.toLowerCase();
  if (!(FILE_MIME_TYPES as readonly string[]).includes(mimeType)) return null;
  try {
    const binary = atob(match[2]!.replace(/\s/g, ''));
    if (binary.length === 0 || binary.length > LEGACY_RECEIPT_MAX_BYTES) return null;
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return { mimeType: mimeType as FileMimeType, blob: new Blob([bytes], { type: mimeType }) };
  } catch {
    return null;
  }
}

export interface ImportedLegacyPayment {
  readonly payment: Payment;
  readonly receipt: { readonly mimeType: FileMimeType; readonly blob: Blob } | null;
  readonly receiptSkipped: boolean;
}

export interface LegacyPaymentsImport {
  readonly entries: readonly ImportedLegacyPayment[];
  readonly skipped: number;
  readonly idMap: Readonly<Record<string, string>>;
  readonly checksum: string;
}

const normalizeMethod = (value: string): PaymentMethod => {
  const trimmed = value.trim();
  return isPaymentMethod(trimmed) ? trimmed : PAYMENT_METHODS[0];
};

/**
 * Convierte `payload.payments` a entidades `Payment` (con `LEGACY_2026_11`, D-48) sin escribir nada.
 * Los recibos se decodifican aparte para guardarlos en `FileStorage` al consumir el payload (D-27).
 */
export function importLegacyPayments(
  payload: LegacyFinancePayload,
  at: Instant,
  fallbackDate: LocalDate,
): LegacyPaymentsImport {
  const { tripId } = payload;
  const legacyToNew = new Map(Object.entries(payload.idMap).map(([id, legacy]) => [legacy, id]));
  const seen = new Set<string>();
  const entries: ImportedLegacyPayment[] = [];
  const idMap: Record<string, string> = {};
  let skipped = 0;

  payload.payments.forEach((raw, index) => {
    let key = raw.id || `pay_${index}`;
    while (seen.has(key)) key = `${key}#${index}`;
    seen.add(key);

    const fromId = Object.hasOwn(payload.idMap, raw.fromId)
      ? raw.fromId
      : legacyToNew.get(raw.fromId);
    const toId = Object.hasOwn(payload.idMap, raw.toId) ? raw.toId : legacyToNew.get(raw.toId);
    const currency = parseCurrency(raw.currency ?? '') ?? 'EUR';
    const amount = moneyFromDecimal(Number(raw.amount) || 0, currency);
    if (!fromId || !toId || !isUuid(fromId) || !isUuid(toId) || !amount.ok) {
      skipped++;
      return;
    }

    const id = legacyPaymentId(tripId, key);
    const legacyId = parseLegacyId(String(raw.id ?? '')) ?? undefined;
    const rate = rateBetween(LEGACY_2026_11, currency, CALCULATION_CURRENCY);
    const receipt = raw.receiptDataUrl ? decodeLegacyReceipt(String(raw.receiptDataUrl)) : null;
    const receiptSkipped = Boolean(raw.receiptDataUrl && !receipt);
    const made = createPayment(
      id,
      tripId,
      {
        from: fromId as MemberId,
        to: toId as MemberId,
        amount: amount.value,
        type: raw.type === 'partial' ? 'partial' : 'full',
        date: parseLocalDate(raw.date ?? '') ?? fallbackDate,
        method: normalizeMethod(String(raw.method ?? '')),
        notes: String(raw.notes ?? ''),
      },
      rate,
      at,
      {
        receipt: null as FileRef | null,
        receiptName: receipt ? String(raw.receiptName ?? '').slice(0, RECEIPT_NAME_MAX) : '',
        legacyId,
      },
    );
    if (!made.ok) {
      skipped++;
      return;
    }
    if (legacyId) idMap[id] = legacyId;
    entries.push({ payment: made.value, receipt, receiptSkipped });
  });

  return {
    entries,
    skipped,
    idMap,
    checksum: paymentsChecksum(payload.payments),
  };
}

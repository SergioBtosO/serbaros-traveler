import type {
  BookingGateRecord,
  BookingItemRecord,
} from '@/shared/infrastructure/db/bookings-tables';
import { isCurrency } from '@/shared/kernel/domain/currency';
import { validateExpenseSplit, type ExpenseSplit } from '@/shared/kernel/domain/expense-split';
import { FILE_MIME_TYPES, type FileRef } from '@/shared/kernel/domain/file-ref';
import { isUuid } from '@/shared/kernel/domain/id';
import type { BookingItemId, FileId, TripId } from '@/shared/kernel/domain/ids';
import { parseInstant, parseLocalDate } from '@/shared/kernel/domain/time';
import type { BookingGate } from '../../domain/booking-gate';
import type { BookingItem, BookingPayer } from '../../domain/booking-item';
import {
  BOOKING_CATEGORIES,
  BOOKING_DIRECTIONS,
  BOOKING_STATUSES,
} from '../../domain/booking-vocabulary';
import { parseSafeUrl } from '../../domain/safe-url';

/** Versión del formato de `data`. Subirla exige un `upgrade` en TravelerDb y su test. */
export const BOOKING_RECORD_SCHEMA = 1;

const meta = (r: { createdAt: string; updatedAt: string; version: number }) => {
  const createdAt = parseInstant(String(r.createdAt ?? ''));
  const updatedAt = parseInstant(String(r.updatedAt ?? ''));
  return createdAt && updatedAt && Number.isSafeInteger(r.version) && r.version >= 1
    ? { createdAt, updatedAt, version: r.version }
    : null;
};

type GateData = Omit<BookingGate, 'tripId' | 'meta'>;

export function toBookingGateRecord(gate: BookingGate): BookingGateRecord {
  const { tripId, meta: m, ...data } = gate;
  return {
    tripId,
    schemaVersion: BOOKING_RECORD_SCHEMA,
    version: m.version,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
    data: structuredClone(data) as unknown as Readonly<Record<string, unknown>>,
  };
}

/** Ilegible (esquema, ids o tipos inesperados) → `null`, sin reescribirlo. */
export function toBookingGate(record: BookingGateRecord): BookingGate | null {
  const m = meta(record);
  const d = record.data as unknown as GateData | undefined;
  if (record.schemaVersion !== BOOKING_RECORD_SCHEMA || !m || !d || !isUuid(record.tripId)) {
    return null;
  }
  const flags = [d.routeApproved, d.budgetApproved, d.membersConfirmed, d.approved];
  if (flags.some((f) => typeof f !== 'boolean') || !Array.isArray(d.checklist)) return null;
  if (d.checklist.some((t) => typeof t?.id !== 'string' || typeof t.text !== 'string')) return null;
  return {
    tripId: record.tripId as TripId,
    routeApproved: d.routeApproved,
    budgetApproved: d.budgetApproved,
    membersConfirmed: d.membersConfirmed,
    approved: d.approved,
    checklist: d.checklist.map((t) => ({ id: t.id, text: t.text, done: !!t.done })),
    legacyImport: d.legacyImport ?? null,
    meta: m,
  };
}

type ItemData = Omit<BookingItem, 'id' | 'tripId' | 'sourceKey' | 'legacyId' | 'meta'>;

export function toBookingItemRecord(item: BookingItem): BookingItemRecord {
  const { id, tripId, sourceKey, legacyId, meta: m, ...data } = item;
  return {
    id,
    tripId,
    ...(sourceKey ? { sourceKey } : {}),
    ...(legacyId ? { legacyId } : {}),
    schemaVersion: BOOKING_RECORD_SCHEMA,
    version: m.version,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
    data: structuredClone(data) as unknown as Readonly<Record<string, unknown>>,
  };
}

const validPayer = (p: BookingPayer | undefined): boolean =>
  !!p && (p.kind === 'fund' || p.kind === 'none' || (p.kind === 'member' && isUuid(p.memberId)));

/** D-48: una tasa ilegible se descarta (finance usa entonces `legacy-2026-11`), sin perder la partida. */
function appliedRateOf(value: unknown, currency: string): BookingItem['appliedRate'] {
  const r = value as BookingItem['appliedRate'] | undefined;
  const valid =
    !!r &&
    typeof r.tableVersion === 'string' &&
    r.from === currency &&
    isCurrency(r.to) &&
    typeof r.rate === 'string' &&
    /^\d{1,18}\/\d{1,18}$/.test(r.rate);
  return valid ? { tableVersion: r.tableVersion, from: r.from, to: r.to, rate: r.rate } : undefined;
}

const optionalDate = (value: unknown): boolean =>
  value === null || (typeof value === 'string' && parseLocalDate(value) !== null);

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

function validSplitOf(
  raw: unknown,
  totalMinor: number,
  participantIds: readonly BookingItem['participants']['ids'][number][],
): { readonly ok: boolean; readonly split?: ExpenseSplit } {
  if (raw === undefined) return { ok: true };
  if (!raw || typeof raw !== 'object') return { ok: false };
  const s = raw as { kind?: unknown; entries?: unknown };
  if (s.kind === 'equal') return { ok: true };
  if ((s.kind !== 'shares' && s.kind !== 'exact') || !Array.isArray(s.entries)) {
    return { ok: false };
  }
  for (const e of s.entries) {
    if (!e || typeof e !== 'object') return { ok: false };
    const entry = e as { memberId?: unknown };
    if (typeof entry.memberId !== 'string' || !isUuid(entry.memberId)) return { ok: false };
  }
  const checked = validateExpenseSplit(raw as ExpenseSplit, totalMinor, participantIds);
  return checked.ok ? { ok: true, split: checked.value } : { ok: false };
}

export function toBookingItem(record: BookingItemRecord): BookingItem | null {
  const m = meta(record);
  const d = record.data as unknown as ItemData | undefined;
  if (record.schemaVersion !== BOOKING_RECORD_SCHEMA || !m || !d) return null;
  let splitCheck: { readonly ok: boolean; readonly split?: ExpenseSplit };
  try {
    const validBase =
      isUuid(record.id) &&
      isUuid(record.tripId) &&
      (BOOKING_CATEGORIES as readonly string[]).includes(d.category) &&
      (d.direction === undefined ||
        (BOOKING_DIRECTIONS as readonly string[]).includes(d.direction)) &&
      (BOOKING_STATUSES as readonly string[]).includes(d.status) &&
      typeof d.title === 'string' &&
      Number.isSafeInteger(d.cost?.amountMinor) &&
      d.cost.amountMinor >= 0 &&
      isCurrency(d.cost.currency) &&
      validPayer(d.payer) &&
      (d.participants?.mode === 'auto' || d.participants?.mode === 'manual') &&
      d.participants.ids.every(isUuid) &&
      optionalDate(d.startDate) &&
      optionalDate(d.endDate) &&
      (d.url === null || (parseSafeUrl(d.url).ok && d.url !== '')) &&
      (d.routeStopRef === null || isUuid(d.routeStopRef)) &&
      typeof d.manuallyEdited === 'boolean' &&
      (d.receipt === undefined || d.receipt === null || validFileRef(d.receipt)) &&
      (d.receiptName === undefined || typeof d.receiptName === 'string');
    if (!validBase) return null;
    splitCheck = validSplitOf(d.split, d.cost.amountMinor, d.participants.ids);
    if (!splitCheck.ok) return null;
  } catch {
    return null;
  }
  const { appliedRate, receipt, receiptName, split: _rawSplit, direction, ...rest } = d;
  void _rawSplit;
  const rate = appliedRateOf(appliedRate, d.cost.currency);
  const normalizedReceipt: FileRef | null | undefined =
    receipt === undefined
      ? undefined
      : receipt
        ? {
            fileId: receipt.fileId as FileId,
            mimeType: receipt.mimeType,
            sizeBytes: receipt.sizeBytes,
          }
        : null;
  return {
    ...rest,
    ...(direction === 'income' ? { direction: 'income' as const } : {}),
    ...(rate ? { appliedRate: rate } : {}),
    ...(splitCheck.split && splitCheck.split.kind !== 'equal' ? { split: splitCheck.split } : {}),
    ...(normalizedReceipt !== undefined ? { receipt: normalizedReceipt } : {}),
    ...(receiptName !== undefined ? { receiptName } : {}),
    id: record.id as BookingItemId,
    tripId: record.tripId as TripId,
    sourceKey: (record.sourceKey ?? null) as BookingItem['sourceKey'],
    ...(record.legacyId ? { legacyId: record.legacyId } : {}),
    meta: m,
  };
}

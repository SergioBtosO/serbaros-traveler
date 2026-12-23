import type { ExpenseSplit } from '@/shared/kernel/domain/expense-split';
import type { BookingItemId, MemberId, RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { LocalDate } from '@/shared/kernel/domain/time';
import { apiMetadata, known, toFileRef } from '@/shared/infrastructure/http/api-mapping';
import type { Schemas } from '@/shared/infrastructure/http/traveler-api';
import type { BookingGate } from '../../domain/booking-gate';
import type { BookingItem, BookingPayer } from '../../domain/booking-item';
import {
  BOOKING_CATEGORIES,
  BOOKING_STATUSES,
  type BookingSourceKey,
} from '../../domain/booking-vocabulary';
import { parseSafeUrl } from '../../domain/safe-url';

export const toGate = (tripId: TripId, value: Schemas['BookingGate']): BookingGate => ({
  tripId,
  routeApproved: value.routeApproved,
  budgetApproved: value.budgetApproved,
  membersConfirmed: value.membersConfirmed,
  approved: value.approved,
  checklist: value.checklist,
  legacyImport: null,
  meta: apiMetadata(value.version),
});

/** Partes iguales es la ausencia de reparto, como en el dispositivo. */
const toSplit = (value: Schemas['ExpenseSplit']): { split?: ExpenseSplit } =>
  value.kind === 'equal' ? {} : { split: value as ExpenseSplit };

const toUrl = (value: string | null) => {
  const parsed = parseSafeUrl(value ?? '');
  return parsed.ok ? parsed.value : null;
};

export const toItem = (tripId: TripId, value: Schemas['BookingItem']): BookingItem => ({
  id: value.id as BookingItemId,
  tripId,
  category: known(BOOKING_CATEGORIES, value.category, 'other'),
  ...(value.direction === 'income' ? { direction: 'income' as const } : {}),
  title: value.title,
  status: known(BOOKING_STATUSES, value.status, 'pending'),
  cost: value.cost,
  payer: value.payer as BookingPayer,
  participants: {
    mode: value.participants.mode,
    ids: value.participants.memberIds as readonly MemberId[],
  },
  ...toSplit(value.split),
  startDate: value.startDate as LocalDate | null,
  endDate: value.endDate as LocalDate | null,
  location: value.location,
  code: value.code,
  url: toUrl(value.url),
  notes: value.notes,
  sourceKey: value.sourceKey as BookingSourceKey | null,
  source: value.source && {
    kind: value.source.kind,
    routeId: value.source.routeId as RouteId,
    stopRef: value.source.stopId as StopId,
    ...(value.source.fromStopId ? { fromStopRef: value.source.fromStopId as StopId } : {}),
  },
  routeStopRef: value.routeStopRef as StopId | null,
  manuallyEdited: value.manuallyEdited,
  ...(value.appliedRate ? { appliedRate: value.appliedRate } : {}),
  receipt: toFileRef(value.receipt),
  receiptName: value.receiptName,
  meta: apiMetadata(value.version),
});

export const fromItem = (item: BookingItem): Schemas['BookingItemInput'] => ({
  category: item.category,
  direction: item.direction ?? 'expense',
  title: item.title,
  status: item.status,
  cost: item.cost,
  payer: item.payer,
  participants: { mode: item.participants.mode, memberIds: item.participants.ids },
  split: item.split ?? { kind: 'equal' },
  startDate: item.startDate,
  endDate: item.endDate,
  location: item.location,
  code: item.code,
  url: item.url,
  notes: item.notes,
});

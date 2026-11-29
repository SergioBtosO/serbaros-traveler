import { parseCurrency, type Currency } from '@/shared/kernel/domain/currency';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import { isUuid } from '@/shared/kernel/domain/id';
import {
  parseLegacyId,
  type BookingItemId,
  type MemberId,
  type StopId,
  type TripId,
} from '@/shared/kernel/domain/ids';
import { moneyFromDecimal, zeroMoney } from '@/shared/kernel/domain/money';
import { cleanText } from '@/shared/kernel/domain/text';
import { parseLocalDate, type Instant } from '@/shared/kernel/domain/time';
import type { BookingGate, ChecklistTask } from '../domain/booking-gate';
import type { BookingItem, BookingPayer } from '../domain/booking-item';
import { batchInstant } from '../domain/route-to-booking-sync';
import {
  BOOKING_CATEGORIES,
  BOOKING_STATUSES,
  type BookingCategory,
  type BookingSourceKey,
  type BookingStatus,
} from '../domain/booking-vocabulary';
import { parseSafeUrl } from '../domain/safe-url';
import type { LegacyBookingItem, LegacyBookingPayload } from './legacy-booking-payload-reader';

export const LEGACY_BOOKING_SOURCE = 'localStorage#booking-v1' as const;

/** FNV-1a de 32 bits (determinista, sin IO). No es criptográfico: solo traza e ids estables. */
function fnv1a(text: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

const hex = (n: number) => n.toString(16).padStart(8, '0');

/** Huella del payload consumido (traza del `MigrationRecord` propio, ADR-005). */
export const payloadChecksum = (text: string): string =>
  `fnv1a64:${hex(fnv1a(text, 0x811c9dc5))}${hex(fnv1a(text, 0x01000193))}`;

/**
 * Id V1 de una partida legacy: UUID v8 derivado de `tripId` y del id legacy. Es el mismo cada vez que
 * se lee el payload, antes y después de consumirlo, así que Agenda puede citar `booking:<id>` desde el
 * primer momento (claves `bk_<id legacy>`).
 */
export function legacyBookingItemId(tripId: TripId, legacyId: string): BookingItemId {
  const seed = `${tripId}:${legacyId}`;
  const raw = [0x811c9dc5, 0x5bd1e995, 0x27d4eb2f, 0x165667b1]
    .map((s) => hex(fnv1a(seed, s)))
    .join('');
  const variant = ((parseInt(raw[16]!, 16) & 0x3) | 0x8).toString(16);
  const uuid = `${raw.slice(0, 8)}-${raw.slice(8, 12)}-8${raw.slice(13, 16)}-${variant}${raw.slice(17, 20)}-${raw.slice(20, 32)}`;
  return uuid as BookingItemId;
}

/** Sustituye los ids legacy de una clave (`lodging_stop_1`) por los V1 del `idMap` (ADR-019). */
function remapKey(key: string, legacyToNew: ReadonlyMap<string, string>): string {
  let out = key;
  const byLength = [...legacyToNew.entries()].sort((a, b) => b[0].length - a[0].length);
  for (const [legacy, id] of byLength) out = out.split(legacy).join(id);
  return out;
}

const CATEGORY_ALIASES: Readonly<Record<string, BookingCategory>> = { activity: 'activities' };

const category = (value: string): BookingCategory =>
  CATEGORY_ALIASES[value] ??
  ((BOOKING_CATEGORIES as readonly string[]).includes(value)
    ? (value as BookingCategory)
    : 'other');

const status = (value: string): BookingStatus =>
  (BOOKING_STATUSES as readonly string[]).includes(value) ? (value as BookingStatus) : 'pending';

export interface LegacyBookingImport {
  readonly gate: BookingGate;
  readonly items: readonly BookingItem[];
}

/**
 * Convierte el payload legacy de reservas (B1) en la puerta y las partidas de V1, sin escribir nada.
 * Paridad de datos: estados, costes (half-even a céntimos, ADR-018), pagador (`__fund__` → fondo,
 * `""` → sin pagador), reparto (manual si lo era; si no, automático con los ids guardados de respaldo,
 * legacy pre-v30 incluido) y claves de generación. Las importadas no llevan `source`: D-45 no las
 * recalcula nunca. Un id legacy que no está en el `idMap` se descarta (no hay integrante o parada).
 */
export function importLegacyBookings(
  payload: LegacyBookingPayload,
  at: Instant,
  fallbackCurrency: Currency,
): LegacyBookingImport {
  const { tripId } = payload;
  const legacyToNew = new Map(Object.entries(payload.idMap).map(([id, legacy]) => [legacy, id]));
  const member = (legacy: string): MemberId | null => {
    const id = legacyToNew.get(legacy);
    return id && isUuid(id) ? (id as MemberId) : null;
  };
  const seen = new Set<string>();

  const items = payload.items.map((raw: LegacyBookingItem, index): BookingItem => {
    let key = raw.id || `item_${index}`;
    while (seen.has(key)) key = `${key}#${index}`;
    seen.add(key);
    const currency = parseCurrency(raw.currency) ?? fallbackCurrency;
    const cost = moneyFromDecimal(Math.max(0, Number(raw.cost) || 0), currency);
    const payer: BookingPayer =
      raw.payerId === '__fund__'
        ? { kind: 'fund' }
        : member(raw.payerId)
          ? { kind: 'member', memberId: member(raw.payerId)! }
          : { kind: 'none' };
    const ids = raw.participantIds.map(member).filter((id): id is MemberId => id !== null);
    const manual = raw.participantsManual === true || (!raw.autoParticipants && ids.length > 0);
    const stop = raw.routeStopId ? legacyToNew.get(raw.routeStopId) : undefined;
    const url = parseSafeUrl(raw.url ?? '');
    const legacyId = parseLegacyId(raw.id);
    return {
      id: legacyBookingItemId(tripId, key),
      tripId,
      category: category(raw.category),
      title: cleanText(raw.title) || 'Reserva sin nombre',
      status: status(raw.status),
      cost: cost.ok ? cost.value : zeroMoney(currency),
      payer,
      participants: { mode: manual ? 'manual' : 'auto', ids },
      startDate: parseLocalDate(raw.startDate ?? ''),
      endDate: parseLocalDate(raw.endDate ?? ''),
      location: cleanText(raw.location ?? ''),
      code: cleanText(raw.code ?? ''),
      url: url.ok ? url.value : null,
      notes: (raw.notes ?? '').trim(),
      sourceKey: raw.sourceId ? (remapKey(raw.sourceId, legacyToNew) as BookingSourceKey) : null,
      source: null,
      routeStopRef: stop && isUuid(stop) ? (stop as StopId) : null,
      manuallyEdited: false,
      ...(legacyId ? { legacyId } : {}),
      // Conserva el orden del legacy al leer (los ids derivados no lo siguen).
      meta: newMetadata(batchInstant(at, index)),
    };
  });

  const checklist: ChecklistTask[] = payload.checklist
    .map((t, i) => ({ id: t.id || `chk_legacy_${i}`, text: cleanText(t.text), done: !!t.done }))
    .filter((t) => t.text);
  const checksum = payloadChecksum(
    JSON.stringify({
      approved: payload.approved,
      routeApproved: payload.routeApproved,
      budgetApproved: payload.budgetApproved,
      membersConfirmed: payload.membersConfirmed,
      checklist: payload.checklist,
      items: payload.items,
    }),
  );
  return {
    gate: {
      tripId,
      routeApproved: payload.routeApproved,
      budgetApproved: payload.budgetApproved,
      membersConfirmed: payload.membersConfirmed,
      approved: payload.approved,
      checklist,
      legacyImport: { sourceKey: LEGACY_BOOKING_SOURCE, checksum, items: items.length, at },
      meta: newMetadata(at),
    },
    items,
  };
}

import { dateRange } from '@/shared/kernel/domain/date-range';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { newMetadata, type EntityMetadata } from '@/shared/kernel/domain/entity-metadata';
import type {
  BookingItemId,
  LegacyId,
  MemberId,
  RouteId,
  StopId,
  TripId,
} from '@/shared/kernel/domain/ids';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import {
  LEGACY_2026_11,
  type AppliedExchangeRate,
  type ExchangeRateTable,
} from '@/shared/kernel/domain/exchange-rates';
import {
  expenseSplitEquals,
  validateExpenseSplit,
  type ExpenseSplit,
} from '@/shared/kernel/domain/expense-split';
import { moneyEquals, type Money } from '@/shared/kernel/domain/money';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { cleanText } from '@/shared/kernel/domain/text';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import type {
  BookingCategory,
  BookingDirection,
  BookingSourceKey,
  BookingStatus,
} from './booking-vocabulary';
import { parseSafeUrl, type SafeUrl } from './safe-url';

export const BOOKING_TITLE_MAX = 120;
export const BOOKING_TEXT_MAX = 2000;

/** Quién pagó: un integrante, el fondo común (legacy `__fund__`) o nadie todavía (legacy `""`). */
export type BookingPayer =
  | { readonly kind: 'member'; readonly memberId: MemberId }
  | { readonly kind: 'fund' }
  | { readonly kind: 'none' };

export const NO_PAYER: BookingPayer = { kind: 'none' };

/**
 * Entre quiénes se reparte. `auto`: lo decide `ParticipantResolver` (presencia en la ruta); `ids` son
 * los guardados, el respaldo si la parada ya no está. `manual`: los elige el usuario.
 */
export interface BookingParticipants {
  readonly mode: 'auto' | 'manual';
  readonly ids: readonly MemberId[];
}

/** De dónde sale una partida generada desde la ruta (RN-39). Las manuales e importadas no llevan. */
export interface BookingSource {
  readonly kind: 'lodging' | 'leg';
  readonly routeId: RouteId;
  readonly stopRef: StopId;
  /** Parada de salida del tramo (solo `leg`). */
  readonly fromStopRef?: StopId;
}

/** Partida de reserva y gasto a la vez (raíz simple, C3, domain-model §4.3). */
export interface BookingItem {
  readonly id: BookingItemId;
  readonly tripId: TripId;
  readonly category: BookingCategory;
  /** Por defecto `'expense'`; si es `'income'`, representa un ingreso o devolución. */
  readonly direction?: BookingDirection;
  readonly title: string;
  readonly status: BookingStatus;
  readonly cost: Money;
  readonly payer: BookingPayer;
  readonly participants: BookingParticipants;
  /** Reparto desigual opcional (`shares` o `exact`). Si falta o es `equal`, reparte por igual. */
  readonly split?: ExpenseSplit;
  readonly startDate: LocalDate | null;
  readonly endDate: LocalDate | null;
  readonly location: string;
  /** Localizador: dato sensible (ADR-007). */
  readonly code: string;
  readonly url: SafeUrl | null;
  readonly notes: string;
  /** Clave de generación (RN-40). También la llevan las altas pre-rellenadas desde «Por destino». */
  readonly sourceKey: BookingSourceKey | null;
  readonly source: BookingSource | null;
  readonly routeStopRef: StopId | null;
  /** **D-45**: el usuario cambió coste o reparto de una partida generada; ya no se recalcula. */
  readonly manuallyEdited: boolean;
  /**
   * **D-48**: tasa con que el coste se convierte a EUR (la moneda de cálculo de finance). La pone el
   * caso de uso al guardar (`stampAppliedRate`). Sin ella (lo registrado antes de S06), finance usa
   * `legacy-2026-11`.
   */
  readonly appliedRate?: AppliedExchangeRate;
  /** Comprobante opcional adjunto (ADR-017, D-27: referencia en `FileStorage`). */
  readonly receipt?: FileRef | null;
  readonly receiptName?: string;
  readonly legacyId?: LegacyId;
  readonly meta: EntityMetadata;
}

/** Lo que llega del formulario (alta o edición). */
export interface BookingItemInput {
  readonly category: BookingCategory;
  readonly direction?: BookingDirection;
  readonly title: string;
  readonly status: BookingStatus;
  readonly cost: Money;
  readonly payer: BookingPayer;
  readonly participants: BookingParticipants;
  readonly split?: ExpenseSplit;
  readonly startDate: LocalDate | null;
  readonly endDate: LocalDate | null;
  readonly location: string;
  readonly code: string;
  readonly url: string;
  readonly notes: string;
  /** Solo en altas pre-rellenadas desde «Por destino» (legacy `lodging_<id>`, `activity_<id>`…). */
  readonly sourceKey?: BookingSourceKey | null;
  readonly routeStopRef?: StopId | null;
}

/** Estado por defecto de las altas manuales (RN-43). */
export const MANUAL_DEFAULT_STATUS: BookingStatus = 'reserved';

interface ValidFields {
  readonly title: string;
  readonly url: SafeUrl | null;
  readonly location: string;
  readonly code: string;
  readonly notes: string;
  readonly split: ExpenseSplit | undefined;
}

function validate(input: BookingItemInput): Result<ValidFields, DomainError> {
  const title = cleanText(input.title);
  if (!title) return err(domainError('BOOKING_TITLE_REQUIRED', 'El nombre es obligatorio'));
  if (title.length > BOOKING_TITLE_MAX) {
    return err(domainError('BOOKING_TITLE_TOO_LONG', `Máximo ${BOOKING_TITLE_MAX} caracteres`));
  }
  if (input.cost.amountMinor < 0) {
    return err(domainError('BOOKING_COST_NEGATIVE', 'El coste no puede ser negativo'));
  }
  const dates = dateRange(input.startDate, input.endDate);
  if (!dates.ok) return dates;
  const url = parseSafeUrl(input.url);
  if (!url.ok) return url;
  const notes = input.notes.trim();
  const location = cleanText(input.location);
  const code = cleanText(input.code);
  if ([notes, location, code].some((t) => t.length > BOOKING_TEXT_MAX)) {
    return err(domainError('BOOKING_TEXT_TOO_LONG', `Máximo ${BOOKING_TEXT_MAX} caracteres`));
  }
  const split = validateExpenseSplit(input.split, input.cost.amountMinor, input.participants.ids);
  if (!split.ok) return split;
  const normalizedSplit = split.value && split.value.kind !== 'equal' ? split.value : undefined;
  return ok({ title, url: url.value, location, code, notes, split: normalizedSplit });
}

/** Alta manual (RN-43: el formulario parte de «reservado»). Nunca se recalcula (D-45). */
export function createBookingItem(
  id: BookingItemId,
  tripId: TripId,
  input: BookingItemInput,
  at: Instant,
): Result<BookingItem, DomainError> {
  const valid = validate(input);
  if (!valid.ok) return valid;
  const { split, ...fields } = valid.value;
  const direction = input.direction === 'income' ? ('income' as const) : undefined;
  return ok({
    id,
    tripId,
    category: input.category,
    ...(direction ? { direction } : {}),
    status: input.status,
    cost: input.cost,
    payer: input.payer,
    participants: {
      mode: split ? 'manual' : input.participants.mode,
      ids: [...input.participants.ids],
    },
    ...(split ? { split } : {}),
    startDate: input.startDate,
    endDate: input.endDate,
    ...fields,
    sourceKey: input.sourceKey ?? null,
    source: null,
    routeStopRef: input.routeStopRef ?? null,
    manuallyEdited: false,
    meta: newMetadata(at),
  });
}

const sameIds = (a: readonly MemberId[], b: readonly MemberId[]): boolean =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join();

/**
 * Edición (legacy `{...old, ...payload}`). Conserva origen, clave y parada. **D-45**: si la partida es
 * generada y cambian el coste o el reparto, queda marcada como editada a mano.
 */
export function updateBookingItem(
  item: BookingItem,
  input: BookingItemInput,
): Result<BookingItem, DomainError> {
  const valid = validate(input);
  if (!valid.ok) return valid;
  const { split, ...fields } = valid.value;
  const nextMode = split ? 'manual' : input.participants.mode;
  const participantsChanged =
    item.participants.mode !== nextMode ||
    sameIds(item.participants.ids, input.participants.ids) === false ||
    !expenseSplitEquals(item.split, split);
  const touched = !moneyEquals(item.cost, input.cost) || participantsChanged;
  const { split: _prevSplit, direction: _prevDirection, ...base } = item;
  void _prevSplit;
  void _prevDirection;
  const direction = input.direction === 'income' ? ('income' as const) : undefined;
  const directionChanged = (item.direction ?? 'expense') !== (direction ?? 'expense');
  return ok({
    ...base,
    category: input.category,
    ...(direction ? { direction } : {}),
    status: input.status,
    cost: input.cost,
    payer: input.payer,
    participants: { mode: nextMode, ids: [...input.participants.ids] },
    ...(split ? { split } : {}),
    startDate: input.startDate,
    endDate: input.endDate,
    ...fields,
    manuallyEdited: item.manuallyEdited || (item.source !== null && (touched || directionChanged)),
  });
}

const NEXT_STATUS: Readonly<Record<BookingStatus, BookingStatus>> = {
  pending: 'reserved',
  reserved: 'paid',
  paid: 'pending',
};

/** Ciclo de la pastilla de estado (legacy l. 9889): pendiente → reservado → pagado → pendiente. */
export const cycleBookingStatus = (item: BookingItem): BookingItem => ({
  ...item,
  status: NEXT_STATUS[item.status],
});

/** **D-45**: solo las generadas que siguen pendientes y sin edición manual se recalculan. */
export const isRecalculable = (item: BookingItem): boolean =>
  item.source !== null && item.status === 'pending' && !item.manuallyEdited;

/** ¿Es el integrante pagador o participante (D-16)? */
export const referencesMember = (item: BookingItem, memberId: MemberId): boolean =>
  (item.payer.kind === 'member' && item.payer.memberId === memberId) ||
  item.participants.ids.includes(memberId);

/** Moneda en que finance calcula saldos (ADR-018). */
const CALCULATION_CURRENCY: Currency = 'EUR';

/** Tasa de `from` a EUR según la tabla, como fracción exacta en texto (D-48). */
function rateToCalculation(table: ExchangeRateTable, from: Currency): AppliedExchangeRate {
  const f = table.rates[from];
  const t = table.rates[CALCULATION_CURRENCY];
  return {
    tableVersion: table.version,
    from,
    to: CALCULATION_CURRENCY,
    rate: `${t.numerator * f.denominator}/${t.denominator * f.numerator}`,
  };
}

/** Gasto real (D-03, D-14): reservada o pagada y con pagador (integrante o fondo). */
export const isActualExpense = (item: BookingItem): boolean =>
  item.status !== 'pending' && item.payer.kind !== 'none';

/**
 * **D-48**: fija la tasa del coste. Si el coste no cambia, se conserva la que tuviera: cambiar después
 * las tasas del viaje no mueve lo ya registrado. Si cambia, o es un alta, toma la de la tabla del viaje.
 * Una partida sin tasa y con el mismo coste (**D-128**, **D-129**):
 * - prevista que pasa a gasto real: la del viaje;
 * - que ya era gasto real: `legacy-2026-11`, con la que se calculaba, para no mover los saldos;
 * - que sigue prevista: continúa sin tasa.
 */
export function stampAppliedRate(
  item: BookingItem,
  before: BookingItem | null,
  table: ExchangeRateTable,
): BookingItem {
  const sameCost = before !== null && moneyEquals(before.cost, item.cost);
  const kept = before?.appliedRate;
  if (sameCost && kept && kept.from === item.cost.currency) return { ...item, appliedRate: kept };
  if (sameCost && !kept && !isActualExpense(before) && !isActualExpense(item)) return item;
  const legacy = sameCost && !kept && isActualExpense(before);
  return {
    ...item,
    appliedRate: rateToCalculation(legacy ? LEGACY_2026_11 : table, item.cost.currency),
  };
}

import type { Currency } from '@/shared/kernel/domain/currency';
import { convertMoney } from '@/shared/kernel/domain/exchange-rates';
import { roundHalfEven, type Money } from '@/shared/kernel/domain/money';
import type { BookingItem } from './booking-item';
import type { BookingCategory } from './booking-vocabulary';

/** Áreas con pestaña y fila de «Estado de organización por área» (RN-45: sin comida ni otros). */
export const BOOKING_AREAS = ['lodging', 'transport', 'activities'] as const;
export type BookingArea = (typeof BOOKING_AREAS)[number];

export interface AreaProgress {
  readonly area: BookingArea;
  readonly total: number;
  readonly done: number;
  readonly pct: number;
  /** Coste de todas las partidas del área, en la moneda del resumen. */
  readonly cost: Money;
}

export interface BookingStats {
  readonly total: number;
  /** Reservadas + pagadas (RN-44). */
  readonly done: number;
  readonly pending: number;
  readonly progressPct: number;
  /** **D-03/D-14**: reservadas o pagadas **con pagador**. */
  readonly real: Money;
  /** Pendientes o sin pagador. */
  readonly forecast: Money;
  readonly paid: Money;
  /** Real / personas del viaje (D-01). */
  readonly realPerPerson: Money;
  readonly areas: readonly AreaProgress[];
}

/** Gasto real (D-03, D-14): reservada o pagada y con pagador (integrante o fondo). */
export const isActualExpense = (item: BookingItem): boolean =>
  item.status !== 'pending' && item.payer.kind !== 'none';

const isDone = (item: BookingItem): boolean => item.status !== 'pending';
const pct = (done: number, total: number): number => (total ? Math.round((done / total) * 100) : 0);

/**
 * **BookingProgress** (RN-44) y KPIs del resumen (P16). Cada coste se convierte una vez a la moneda
 * del resumen (D-13) antes de sumar.
 */
export function bookingStats(
  items: readonly BookingItem[],
  currency: Currency,
  headcount: number,
): BookingStats {
  const sum = (list: readonly BookingItem[]): Money => ({
    amountMinor: list.reduce(
      (acc, i) =>
        acc + (i.direction === 'income' ? -1 : 1) * convertMoney(i.cost, currency).amountMinor,
      0,
    ),
    currency,
  });
  const done = items.filter(isDone).length;
  const real = sum(items.filter(isActualExpense));
  return {
    total: items.length,
    done,
    pending: items.length - done,
    progressPct: pct(done, items.length),
    real,
    forecast: sum(items.filter((i) => !isActualExpense(i))),
    paid: sum(items.filter((i) => i.status === 'paid')),
    realPerPerson: {
      amountMinor: roundHalfEven(real.amountMinor / Math.max(1, headcount)) + 0,
      currency,
    },
    areas: BOOKING_AREAS.map((area) => {
      const list = items.filter((i) => i.category === area);
      const areaDone = list.filter(isDone).length;
      return {
        area,
        total: list.length,
        done: areaDone,
        pct: pct(areaDone, list.length),
        cost: sum(list),
      };
    }),
  };
}

export const isBookingArea = (category: BookingCategory): category is BookingArea =>
  (BOOKING_AREAS as readonly string[]).includes(category);

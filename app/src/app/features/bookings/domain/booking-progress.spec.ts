import cases from '../../../../../../docs/testing/casos-financieros-S00.json';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { BookingItemId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal } from '@/shared/kernel/domain/money';
import type { Instant } from '@/shared/kernel/domain/time';
import type { BookingItem } from './booking-item';
import { bookingStats } from './booking-progress';
import type { BookingCategory, BookingStatus } from './booking-vocabulary';

interface Res01 {
  input: {
    travelers: { id: string }[];
    items: {
      id: string;
      category: string;
      status: BookingStatus;
      cost: number;
      payerId: string;
      participantIds: string[];
    }[];
  };
  v1Expected: {
    bookingStats: {
      progressPct: number;
      done: number;
      total: number;
      realTotal: string;
      forecastTotal: string;
      paidTotal: string;
      realPerPerson: string;
    };
  };
}
const res01 = (cases as unknown as { cases: ({ id: string } & Res01)[] }).cases.find(
  (c) => c.id === 'RES-01',
)!;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const fmt = (m: { amountMinor: number; currency: string }) =>
  `${(m.amountMinor / 100).toFixed(2)} ${m.currency}`;

const toItem = (raw: Res01['input']['items'][number], n: number): BookingItem => {
  const cost = moneyFromDecimal(raw.cost, 'EUR');
  if (!cost.ok) throw new Error('money');
  return {
    id: uuid(900 + n) as BookingItemId,
    tripId: uuid(1) as TripId,
    category: (raw.category === 'activity' ? 'activities' : raw.category) as BookingCategory,
    title: raw.id,
    status: raw.status,
    cost: cost.value,
    payer: { kind: 'member', memberId: uuid(100 + n) as MemberId },
    participants: { mode: 'manual', ids: [] },
    startDate: null,
    endDate: null,
    location: '',
    code: '',
    url: null,
    notes: '',
    sourceKey: null,
    source: null,
    routeStopRef: null,
    manuallyEdited: false,
    meta: newMetadata('2026-11-28T10:00:00.000Z' as Instant),
  };
};

describe('BookingProgress y KPIs de Reservas (RN-44, D-03, D-14)', () => {
  const items = res01.input.items.map(toItem);

  it('RES-01: avance, real, previsto, pagado y real por persona', () => {
    const stats = bookingStats(items, 'EUR', res01.input.travelers.length);
    const e = res01.v1Expected.bookingStats;
    expect(stats.progressPct).toBe(e.progressPct);
    expect(stats.done).toBe(e.done);
    expect(stats.total).toBe(e.total);
    expect(fmt(stats.real)).toBe(e.realTotal);
    expect(fmt(stats.forecast)).toBe(e.forecastTotal);
    expect(fmt(stats.paid)).toBe(e.paidTotal);
    expect(fmt(stats.realPerPerson)).toBe(e.realPerPerson);
  });

  it('D-14: una reservada sin pagador cuenta como prevista', () => {
    const noPayer = { ...items[1]!, payer: { kind: 'none' as const } };
    const stats = bookingStats([items[0]!, noPayer], 'EUR', 3);
    expect(fmt(stats.real)).toBe('300.00 EUR');
    expect(fmt(stats.forecast)).toBe('100.00 EUR');
  });

  it('estado por área: lodging, transport y activities; convierte a la moneda del resumen', () => {
    const usd = { ...items[1]!, cost: { amountMinor: 10800, currency: 'USD' as const } };
    const stats = bookingStats([items[0]!, usd, items[2]!], 'EUR', 3);
    expect(stats.areas.map((a) => [a.area, a.done, a.total, a.pct, fmt(a.cost)])).toEqual([
      ['lodging', 1, 1, 100, '300.00 EUR'],
      ['transport', 1, 1, 100, '100.00 EUR'],
      ['activities', 0, 1, 0, '50.00 EUR'],
    ]);
    expect(bookingStats([], 'EUR', 2).progressPct).toBe(0);
  });
});

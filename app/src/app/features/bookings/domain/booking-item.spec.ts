import type { BookingItemId, MemberId, RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import {
  createBookingItem,
  cycleBookingStatus,
  isRecalculable,
  MANUAL_DEFAULT_STATUS,
  referencesMember,
  updateBookingItem,
  type BookingItem,
  type BookingItemInput,
} from './booking-item';

const at = '2026-11-28T10:00:00.000Z' as Instant;
const A = '00000000-0000-4000-8000-0000000000a1' as MemberId;
const B = '00000000-0000-4000-8000-0000000000b1' as MemberId;
const tripId = '00000000-0000-4000-8000-000000000001' as TripId;
const id = '00000000-0000-4000-8000-000000000099' as BookingItemId;

const input = (patch: Partial<BookingItemInput> = {}): BookingItemInput => ({
  category: 'lodging',
  title: 'Hotel Central',
  status: MANUAL_DEFAULT_STATUS,
  cost: { amountMinor: 18000, currency: 'EUR' },
  payer: { kind: 'member', memberId: A },
  participants: { mode: 'manual', ids: [A, B] },
  startDate: null,
  endDate: null,
  location: 'Ciudad A',
  code: '',
  url: '',
  notes: '',
  ...patch,
});

const created = (patch: Partial<BookingItemInput> = {}): BookingItem => {
  const r = createBookingItem(id, tripId, input(patch), at);
  if (!r.ok) throw new Error(r.error.code);
  return r.value;
};

const generated = (): BookingItem => ({
  ...created({ status: 'pending', participants: { mode: 'auto', ids: [A, B] } }),
  source: { kind: 'lodging', routeId: 'r' as RouteId, stopRef: 's' as StopId },
});

describe('BookingItem', () => {
  it('RN-43: el alta manual parte de «reservado» y no es recalculable', () => {
    const item = created();
    expect(item.status).toBe('reserved');
    expect(item.source).toBeNull();
    expect(isRecalculable(item)).toBe(false);
  });

  it.each([
    [{ title: '  ' }, 'BOOKING_TITLE_REQUIRED'],
    [{ cost: { amountMinor: -1, currency: 'EUR' as const } }, 'BOOKING_COST_NEGATIVE'],
    [{ url: 'javascript:alert(1)' }, 'BOOKING_URL_UNSAFE'],
    [
      { startDate: '2026-12-10' as LocalDate, endDate: '2026-12-01' as LocalDate },
      'DATE_RANGE_END_BEFORE_START',
    ],
  ])('rechaza %o con %s', (patch, code) => {
    const r = createBookingItem(id, tripId, input(patch), at);
    expect(r.ok ? null : r.error.code).toBe(code);
  });

  it('ciclo de estado pendiente → reservado → pagado → pendiente', () => {
    const p = created({ status: 'pending' });
    const states = [p, cycleBookingStatus(p)];
    states.push(cycleBookingStatus(states[1]!));
    states.push(cycleBookingStatus(states[2]!));
    expect(states.map((s) => s.status)).toEqual(['pending', 'reserved', 'paid', 'pending']);
  });

  it('D-45: editar coste o reparto de una generada la marca como editada', () => {
    const item = generated();
    expect(isRecalculable(item)).toBe(true);
    const sameValues = updateBookingItem(
      item,
      input({ status: 'pending', participants: item.participants }),
    );
    expect(sameValues.ok && sameValues.value.manuallyEdited).toBe(false);
    const cost = updateBookingItem(
      item,
      input({
        status: 'pending',
        participants: item.participants,
        cost: { amountMinor: 1, currency: 'EUR' },
      }),
    );
    expect(cost.ok && cost.value.manuallyEdited).toBe(true);
    const split = updateBookingItem(
      item,
      input({ status: 'pending', participants: { mode: 'manual', ids: [A] } }),
    );
    expect(split.ok && isRecalculable(split.value)).toBe(false);
    expect(split.ok && split.value.source).toEqual(item.source);
  });

  it('D-45: una generada reservada ya no es recalculable', () => {
    expect(isRecalculable(cycleBookingStatus(generated()))).toBe(false);
  });

  it('D-16: referencia al integrante como pagador o participante', () => {
    const item = created({ payer: { kind: 'fund' }, participants: { mode: 'manual', ids: [B] } });
    expect(referencesMember(item, B)).toBe(true);
    expect(referencesMember(item, A)).toBe(false);
  });
});

import { Injector, type StaticProvider, type Type } from '@angular/core';
import {
  GetPendingTripPayloadQuery,
  type PendingTripPayload,
} from '@/features/data-portability/public-api';
import { ListTripExpensesQuery, type TripExpenses } from '@/features/bookings/public-api';
import type { BookingItemId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import { BookingsExpenseSource } from './bookings-expense-source';
import { PendingPayloadFinanceReader } from './pending-payload-finance-reader';

const TRIP = 't1' as TripId;
const ANA = 'm1' as MemberId;
const RATE = { tableVersion: 'legacy-2026-11', from: 'EUR', to: 'EUR', rate: '1/1' } as const;

function inject<T>(token: Type<T>, providers: StaticProvider[]): T {
  return Injector.create({
    providers: [...providers, { provide: token, useClass: token, deps: [] }],
  }).get(token);
}

describe('ACL de finance', () => {
  it('BookingsExpenseSource traduce cada partida a Expense sin cambiar cifras (C3)', async () => {
    const expenses: TripExpenses = {
      tripId: TRIP,
      headcount: 2,
      expenses: [
        {
          id: 'i1' as BookingItemId,
          category: 'food',
          title: 'Cena',
          status: 'paid',
          amount: { amountMinor: 9_000, currency: 'EUR' },
          appliedRate: RATE,
          payer: { kind: 'fund' },
          participants: [ANA],
          kind: 'actual',
          legacyId: 'bki_1',
        },
      ],
    };
    const source = inject(BookingsExpenseSource, [
      { provide: ListTripExpensesQuery, useValue: { execute: async () => expenses } },
    ]);
    expect(await source.list(TRIP)).toEqual({
      headcount: 2,
      expenses: [
        {
          itemId: 'i1',
          title: 'Cena',
          category: 'food',
          amount: { amountMinor: 9_000, currency: 'EUR' },
          appliedRate: RATE,
          payer: { kind: 'fund' },
          participants: [ANA],
          kind: 'actual',
          legacyId: 'bki_1',
        },
      ],
    });
  });

  it('PendingPayloadFinanceReader lee pagos, fondo y subgrupos sin tocar el payload (B1)', async () => {
    const booking = {
      payments: [{ id: 'pay_1', fromId: 'trv_b', toId: 'trv_a', amount: 50 }],
      fund: { closed: true, contributions: [{ id: 'fc_1', memberId: 'trv_a', amount: 100 }] },
      subgroups: [{ id: 'sg_1', name: 'Pareja', types: ['couple'], memberIds: ['trv_a'] }],
    };
    const payload = {
      tripId: TRIP,
      booking,
      legacy: { idMap: { [ANA]: 'trv_a' } },
    } as unknown as PendingTripPayload;
    const reader = inject(PendingPayloadFinanceReader, [
      {
        provide: GetPendingTripPayloadQuery,
        useValue: { execute: async (id: string) => (id === TRIP ? payload : null) },
      },
    ]);
    const read = await reader.read(TRIP);
    expect(read?.payments).toBe(booking.payments);
    expect(read?.fund).toEqual(booking.fund);
    expect(read?.subgroups).toBe(booking.subgroups);
    expect(read?.idMap).toEqual({ [ANA]: 'trv_a' });
    expect(await reader.read('t2' as TripId)).toBeNull();
  });
});

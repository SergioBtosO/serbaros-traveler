import { LEGACY_2026_11 } from '@/shared/kernel/domain/exchange-rates';
import {
  ANA,
  BEA,
  CAR,
  TRIP,
  bookingsHarness,
  eurMoney,
  member,
  sampleTrip,
} from '../testing/booking-fixtures';
import type { BookingItemInput } from '../domain/booking-item';
import { CycleBookingStatus, SaveBookingItem } from './booking.use-cases';
import { WorkspaceListTripExpensesQuery } from './trip-expenses.query';

const input = (patch: Partial<BookingItemInput>): BookingItemInput => ({
  category: 'activities',
  title: 'Museo',
  status: 'reserved',
  cost: eurMoney(30),
  payer: { kind: 'member', memberId: ANA },
  participants: { mode: 'manual', ids: [ANA, BEA] },
  startDate: null,
  endDate: null,
  location: 'Ciudad A',
  code: 'LOC-123',
  url: '',
  notes: '',
  ...patch,
});

const query = (h: ReturnType<typeof bookingsHarness>) =>
  new WorkspaceListTripExpensesQuery(h.workspace, h.routes, h.trips);

describe('WorkspaceListTripExpensesQuery (ACL BookingItem → Expense, C3)', () => {
  it('marca real o previsto con D-14 y no expone el localizador', async () => {
    const h = bookingsHarness();
    const save = new SaveBookingItem(h.workspace, h.trips, h.ids, h.clock);
    for (const item of [
      input({ title: 'Real' }),
      input({ title: 'Sin pagador', payer: { kind: 'none' } }),
      input({ title: 'Pendiente', status: 'pending' }),
      input({ title: 'Del fondo', payer: { kind: 'fund' }, status: 'paid' }),
    ]) {
      const saved = await save.execute({ tripId: TRIP, itemId: null, item });
      expect(saved.ok).toBe(true);
    }
    const result = await query(h).execute(TRIP);
    expect(result.expenses.map((e) => [e.title, e.kind])).toEqual([
      ['Real', 'actual'],
      ['Sin pagador', 'planned'],
      ['Pendiente', 'planned'],
      ['Del fondo', 'actual'],
    ]);
    expect(result.expenses[0]).not.toHaveProperty('code');
    expect(result.expenses[0]!.amount).toEqual(eurMoney(30));
    expect(result.expenses[0]!.participants).toEqual([ANA, BEA]);
    // D-01: dos confirmados de tres registrados.
    expect(result.headcount).toBe(2);
  });

  it('en el reparto automático no entran las bajas (D-16)', async () => {
    const h = bookingsHarness({
      trip: sampleTrip([
        member(ANA, 'confirmed'),
        member(BEA, 'confirmed'),
        member(CAR, 'inactive'),
      ]),
    });
    const save = new SaveBookingItem(h.workspace, h.trips, h.ids, h.clock);
    const saved = await save.execute({
      tripId: TRIP,
      itemId: null,
      item: input({ participants: { mode: 'auto', ids: [] } }),
    });
    expect(saved.ok).toBe(true);
    const result = await query(h).execute(TRIP);
    expect(result.expenses[0]!.participants).toEqual([ANA, BEA]);
  });

  it('D-48: expone la tasa guardada al guardar y al ciclar; sin proveedor, ninguna', async () => {
    const h = bookingsHarness();
    const rates = {
      forTrip: async () => ({
        version: 'viaje-v1',
        rates: {
          ...LEGACY_2026_11.rates,
          EUR: { numerator: 1n, denominator: 1n },
          USD: { numerator: 11n, denominator: 10n },
          COP: { numerator: 4000n, denominator: 1n },
        },
      }),
    };
    const save = new SaveBookingItem(h.workspace, h.trips, h.ids, h.clock, rates);
    const saved = await save.execute({
      tripId: TRIP,
      itemId: null,
      item: input({ cost: { amountMinor: 400_000, currency: 'COP' }, status: 'pending' }),
    });
    expect(saved.ok && saved.value.appliedRate?.rate).toBe('1/4000');
    const plain = new SaveBookingItem(h.workspace, h.trips, h.ids, h.clock);
    await plain.execute({ tripId: TRIP, itemId: null, item: input({ title: 'Sin tasa' }) });
    const result = await query(h).execute(TRIP);
    expect(result.expenses.map((e) => e.appliedRate?.rate ?? null)).toEqual(['1/4000', null]);

    const cycle = new CycleBookingStatus(h.workspace, rates);
    const sinTasa = result.expenses[1]!.id;
    const cycled = await cycle.execute({ tripId: TRIP, itemId: sinTasa });
    // Sin tasa y sin cambio de coste: se fija con la que ya se interpretaba (nota de D-48).
    expect(cycled.ok && cycled.value.appliedRate?.tableVersion).toBe('legacy-2026-11');
  });

  it('viaje sin integrantes ni plan: una persona y sin gastos', async () => {
    const h = bookingsHarness({ plan: null, trip: null });
    expect(await query(h).execute(TRIP)).toEqual({ tripId: TRIP, headcount: 1, expenses: [] });
  });
});

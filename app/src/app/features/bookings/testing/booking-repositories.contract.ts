import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import { newMetadata, touch } from '@/shared/kernel/domain/entity-metadata';
import type {
  BookingItemId,
  LegacyId,
  MemberId,
  RouteId,
  StopId,
  TripId,
} from '@/shared/kernel/domain/ids';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import type { BookingGateRepository, BookingItemRepository } from '../application/booking-ports';
import { approveGate, newBookingGate } from '../domain/booking-gate';
import type { BookingItem } from '../domain/booking-item';
import type { BookingSourceKey } from '../domain/booking-vocabulary';
import type { SafeUrl } from '../domain/safe-url';
import { fixtureUuid } from './booking-fixtures';

export interface BookingRepositoriesFixture {
  readonly gates: BookingGateRepository;
  readonly items: BookingItemRepository;
  readonly reopen: () => { gates: BookingGateRepository; items: BookingItemRepository };
}

const at = '2026-11-28T10:00:00.000Z' as Instant;
const trip = (n: number) => fixtureUuid(n) as TripId;

export function sampleItem(n: number, tripId = trip(1), createdAt = at): BookingItem {
  return {
    id: fixtureUuid(500 + n) as BookingItemId,
    tripId,
    category: 'lodging',
    title: `Hotel ${n}`,
    status: 'reserved',
    cost: { amountMinor: 12345, currency: 'USD' },
    payer: { kind: 'member', memberId: fixtureUuid(101) as MemberId },
    participants: { mode: 'auto', ids: [fixtureUuid(101) as MemberId] },
    startDate: '2026-12-01' as LocalDate,
    endDate: null,
    location: 'Ciudad A',
    code: 'ABC123',
    url: 'https://example.test/r' as SafeUrl,
    notes: 'Nota',
    sourceKey: `lodging_${fixtureUuid(201)}` as BookingSourceKey,
    source: {
      kind: 'lodging',
      routeId: fixtureUuid(2) as RouteId,
      stopRef: fixtureUuid(201) as StopId,
    },
    routeStopRef: fixtureUuid(201) as StopId,
    manuallyEdited: false,
    legacyId: 'bki_1' as LegacyId,
    meta: newMetadata(createdAt),
  };
}

/** Test de contrato de BookingGateRepository y BookingItemRepository: memoria y Dexie. */
export function bookingRepositoriesContract(
  name: string,
  create: () => Promise<BookingRepositoriesFixture>,
): void {
  describe(`Repositorios de Reservas · contrato · ${name}`, () => {
    it('la puerta se lee igual desde otra instancia; control optimista (O2)', async () => {
      const { gates, reopen } = await create();
      expect(await gates.get(trip(1))).toBeNull();
      const gate = newBookingGate(trip(1), at);
      await gates.save(gate);
      expect(await reopen().gates.get(trip(1))).toEqual(gate);
      const next = { ...approveGate(gate), meta: touch(gate.meta, at) };
      await gates.save(next);
      await expect(
        reopen().gates.save({ ...gate, meta: touch(gate.meta, at) }),
      ).rejects.toBeInstanceOf(ConcurrencyConflictError);
      await gates.delete(trip(1));
      await gates.delete(trip(1));
      expect(await gates.get(trip(1))).toBeNull();
    });

    it('las partidas se leen igual, por viaje y en orden de alta', async () => {
      const { items, reopen } = await create();
      const second = sampleItem(2, trip(1), '2026-11-28T10:00:00.002Z' as Instant);
      const first = {
        ...sampleItem(1),
        sourceKey: null,
        source: null,
        url: null,
        legacyId: undefined,
      };
      delete (first as { legacyId?: unknown }).legacyId;
      await items.save(second);
      await items.save(first);
      await items.save(sampleItem(3, trip(2)));
      expect(await reopen().items.listByTrip(trip(1))).toEqual([first, second]);
      await expect(items.save(sampleItem(2))).rejects.toBeInstanceOf(ConcurrencyConflictError);
      await items.save({ ...second, status: 'paid', meta: touch(second.meta, at) });
      expect((await items.listByTrip(trip(1)))[1]?.status).toBe('paid');
    });

    it('borrar una partida y todas las del viaje (idempotente)', async () => {
      const { items } = await create();
      await items.save(sampleItem(1));
      await items.save(sampleItem(2));
      await items.save(sampleItem(3, trip(2)));
      await items.delete(sampleItem(1).id);
      expect((await items.listByTrip(trip(1))).map((i) => i.id)).toEqual([sampleItem(2).id]);
      await items.deleteByTrip(trip(1));
      await items.deleteByTrip(trip(1));
      expect(await items.listByTrip(trip(1))).toEqual([]);
      expect(await items.listByTrip(trip(2))).toHaveLength(1);
    });
  });
}

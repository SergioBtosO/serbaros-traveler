import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { BookingItemId, StopId, TripId } from '@/shared/kernel/domain/ids';
import {
  BookingGateRepository,
  BookingItemRepository,
  BookingRouteReader,
  BookingTripReader,
  type BookingTripContext,
} from '../application/booking-ports';
import {
  LegacyBookingPayloadReader,
  type LegacyBookingPayload,
} from '../application/legacy-booking-payload-reader';
import type { BookingGate } from '../domain/booking-gate';
import type { BookingItem } from '../domain/booking-item';
import type { BookingRoutePlan } from '../domain/route-to-booking-sync';

/** Doble en memoria de BookingGateRepository con la semántica del adaptador Dexie. */
export class InMemoryBookingGateRepository extends BookingGateRepository {
  readonly store = new Map<string, BookingGate>();
  failWrites = false;

  async get(tripId: TripId): Promise<BookingGate | null> {
    const gate = this.store.get(tripId);
    return gate ? structuredClone(gate) : null;
  }

  async save(gate: BookingGate): Promise<void> {
    if (this.failWrites) throw new DOMException('Cuota superada', 'QuotaExceededError');
    if ((this.store.get(gate.tripId)?.meta.version ?? 0) !== gate.meta.version - 1) {
      throw new ConcurrencyConflictError('BookingGate', gate.tripId);
    }
    this.store.set(gate.tripId, structuredClone(gate));
  }

  async delete(tripId: TripId): Promise<void> {
    this.store.delete(tripId);
  }
}

/** Doble en memoria de BookingItemRepository (orden de alta, control optimista). */
export class InMemoryBookingItemRepository extends BookingItemRepository {
  readonly store = new Map<string, BookingItem>();

  async listByTrip(tripId: TripId): Promise<readonly BookingItem[]> {
    return [...this.store.values()]
      .filter((i) => i.tripId === tripId)
      .sort((a, b) => a.meta.createdAt.localeCompare(b.meta.createdAt) || a.id.localeCompare(b.id))
      .map((i) => structuredClone(i));
  }

  async save(item: BookingItem): Promise<void> {
    if ((this.store.get(item.id)?.meta.version ?? 0) !== item.meta.version - 1) {
      throw new ConcurrencyConflictError('BookingItem', item.id);
    }
    this.store.set(item.id, structuredClone(item));
  }

  async delete(id: BookingItemId): Promise<void> {
    this.store.delete(id);
  }

  async deleteByTrip(tripId: TripId): Promise<void> {
    for (const [id, item] of this.store) if (item.tripId === tripId) this.store.delete(id);
  }
}

export class StubBookingRouteReader extends BookingRouteReader {
  constructor(public plan: BookingRoutePlan | null = null) {
    super();
  }
  async read(): Promise<BookingRoutePlan | null> {
    return this.plan;
  }
}

export class StubBookingTripReader extends BookingTripReader {
  constructor(public trip: BookingTripContext | null = null) {
    super();
  }
  readonly calls: (readonly StopId[])[] = [];
  async read(
    _tripId: TripId,
    stops: readonly { readonly id: StopId }[],
  ): Promise<BookingTripContext | null> {
    this.calls.push(stops.map((s) => s.id));
    return this.trip;
  }
}

export class StubLegacyBookingPayloadReader extends LegacyBookingPayloadReader {
  constructor(public payload: LegacyBookingPayload | null = null) {
    super();
  }
  async read(tripId: TripId): Promise<LegacyBookingPayload | null> {
    return this.payload?.tripId === tripId ? this.payload : null;
  }
}

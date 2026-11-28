import { Injectable, inject } from '@angular/core';
import { BookingsDbTables } from '@/shared/infrastructure/db/bookings-tables';
import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { BookingItemId, TripId } from '@/shared/kernel/domain/ids';
import { BookingGateRepository, BookingItemRepository } from '../../application/booking-ports';
import type { BookingGate } from '../../domain/booking-gate';
import type { BookingItem } from '../../domain/booking-item';
import {
  toBookingGate,
  toBookingGateRecord,
  toBookingItem,
  toBookingItemRecord,
} from './booking-record-mappers';

/** Adaptador Dexie de BookingGateRepository (tabla `bookingGates`, clave `tripId`), con control optimista. */
@Injectable()
export class DexieBookingGateRepository extends BookingGateRepository {
  private readonly tables = inject(BookingsDbTables);

  async get(tripId: TripId): Promise<BookingGate | null> {
    const record = await this.tables.bookingGates.get(tripId);
    return record ? toBookingGate(record) : null;
  }

  async save(gate: BookingGate): Promise<void> {
    const table = this.tables.bookingGates;
    await table.db.transaction('rw', table, async () => {
      const stored = await table.get(gate.tripId);
      if ((stored?.version ?? 0) !== gate.meta.version - 1) {
        throw new ConcurrencyConflictError('BookingGate', gate.tripId);
      }
      await table.put(toBookingGateRecord(gate));
    });
  }

  async delete(tripId: TripId): Promise<void> {
    await this.tables.bookingGates.delete(tripId);
  }
}

/**
 * Adaptador Dexie de BookingItemRepository (tabla `bookingItems`, índices `tripId` y
 * `[tripId+sourceKey]`). Las ilegibles no aparecen y no se reescriben. Orden: alta y, a igualdad, id.
 */
@Injectable()
export class DexieBookingItemRepository extends BookingItemRepository {
  private readonly tables = inject(BookingsDbTables);

  async listByTrip(tripId: TripId): Promise<readonly BookingItem[]> {
    const records = await this.tables.bookingItems.where('tripId').equals(tripId).toArray();
    return records
      .map(toBookingItem)
      .filter((item): item is BookingItem => item !== null)
      .sort((a, b) => a.meta.createdAt.localeCompare(b.meta.createdAt) || a.id.localeCompare(b.id));
  }

  async save(item: BookingItem): Promise<void> {
    const table = this.tables.bookingItems;
    await table.db.transaction('rw', table, async () => {
      const stored = await table.get(item.id);
      if ((stored?.version ?? 0) !== item.meta.version - 1) {
        throw new ConcurrencyConflictError('BookingItem', item.id);
      }
      await table.put(toBookingItemRecord(item));
    });
  }

  async delete(id: BookingItemId): Promise<void> {
    await this.tables.bookingItems.delete(id);
  }

  async deleteByTrip(tripId: TripId): Promise<void> {
    await this.tables.bookingItems.where('tripId').equals(tripId).delete();
  }
}

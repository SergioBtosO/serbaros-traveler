import { Injectable, inject } from '@angular/core';
import { TripsDbTables } from '@/shared/infrastructure/db/trips-tables';
import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { TripId } from '@/shared/kernel/domain/ids';
import { TripRepository } from '../../application/trip-repository';
import type { Trip } from '../../domain/trip';
import { toTrip, toTripRecord } from './trip-record-mapper';

/**
 * Adaptador Dexie de TripRepository (ADR-009). Escribe solo su registro (no el almacén completo).
 * El control optimista lee y escribe en la misma transacción: si ya hay una transacción abierta
 * (TransactionRunner), Dexie la reutiliza.
 */
@Injectable()
export class DexieTripRepository extends TripRepository {
  private readonly tables = inject(TripsDbTables);

  async get(id: TripId): Promise<Trip | null> {
    const record = await this.tables.trips.get(id);
    return record ? toTrip(record) : null;
  }

  async list(): Promise<readonly Trip[]> {
    const records = await this.tables.trips.orderBy('updatedAt').reverse().toArray();
    return records.map(toTrip).filter((trip): trip is Trip => trip !== null);
  }

  async save(trip: Trip): Promise<void> {
    const table = this.tables.trips;
    await table.db.transaction('rw', table, async () => {
      const stored = await table.get(trip.id);
      if ((stored?.version ?? 0) !== trip.meta.version - 1) {
        throw new ConcurrencyConflictError('Trip', trip.id);
      }
      await table.put(toTripRecord(trip));
    });
  }

  async delete(id: TripId): Promise<void> {
    await this.tables.trips.delete(id);
  }
}

import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { TripId } from '@/shared/kernel/domain/ids';
import { TripRepository } from '../application/trip-repository';
import type { Trip } from '../domain/trip';

/**
 * Doble en memoria de TripRepository, con la misma semántica que el adaptador Dexie (orden, control
 * optimista, copias). `failWrites` simula IndexedDB lleno o bloqueado; `failReads`, no disponible.
 */
export class InMemoryTripRepository extends TripRepository {
  private readonly store = new Map<string, Trip>();
  failWrites = false;
  failReads = false;

  constructor(trips: readonly Trip[] = []) {
    super();
    for (const trip of trips) this.store.set(trip.id, structuredClone(trip));
  }

  async get(id: TripId): Promise<Trip | null> {
    if (this.failReads) throw new DOMException('No disponible', 'UnknownError');
    const trip = this.store.get(id);
    return trip ? structuredClone(trip) : null;
  }

  async list(): Promise<readonly Trip[]> {
    if (this.failReads) throw new DOMException('No disponible', 'UnknownError');
    return [...this.store.values()]
      .sort((a, b) => b.meta.updatedAt.localeCompare(a.meta.updatedAt))
      .map((trip) => structuredClone(trip));
  }

  async save(trip: Trip): Promise<void> {
    if (this.failWrites) throw new DOMException('Cuota superada', 'QuotaExceededError');
    const stored = this.store.get(trip.id);
    if ((stored?.meta.version ?? 0) !== trip.meta.version - 1) {
      throw new ConcurrencyConflictError('Trip', trip.id);
    }
    this.store.set(trip.id, structuredClone(trip));
  }

  async delete(id: TripId): Promise<void> {
    if (this.failWrites) throw new DOMException('Bloqueado', 'InvalidStateError');
    this.store.delete(id);
  }
}

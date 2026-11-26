import { Injectable, inject } from '@angular/core';
import { TripScopedDataEraser } from '@/shared/kernel/application/trip-scoped-data-eraser';
import { TravelerDb } from './traveler-db';

/**
 * Adaptador de TripScopedDataEraser sobre TravelerDb. Borra por `tripId` las tablas que cuelgan de un
 * viaje sin dueño en trips ni planning. Si ya hay una transacción abierta (la de DeleteTrip), Dexie la
 * reutiliza. Al añadir una tabla de este tipo, se añade aquí y en su test.
 */
@Injectable()
export class DexieTripScopedDataEraser extends TripScopedDataEraser {
  private readonly db = inject(TravelerDb);

  async eraseTrip(tripId: string): Promise<void> {
    await this.db.legacyPayloads.delete(tripId);
  }
}

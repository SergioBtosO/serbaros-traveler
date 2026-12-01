import { Injectable, inject } from '@angular/core';
import { TripScopedDataEraser } from '@/shared/kernel/application/trip-scoped-data-eraser';
import { activityClearedKey } from './dexie-activity-log';
import { TravelerDb } from './traveler-db';

/** Mismo `sourceKey` que `PAYMENTS_MIGRATION_SOURCE` en finance; la marca del fondo va dentro de `commonFunds`. */
const FINANCE_PAYMENTS_MIGRATION_SOURCE = 'localStorage#finance-payments-v1';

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
    // Bitácora del viaje (RN-10) y su marca de «Borrar historial».
    await this.db.activity.where('tripId').equals(tripId).delete();
    await this.db.meta.delete(activityClearedKey(tripId));
    // Adjuntos del viaje (ADR-017): portada, fotos y recibos se borran con él.
    await this.db.files.where('tripId').equals(tripId).delete();
    // Finanzas del viaje (S06): pagos, fondo común (que contiene `legacyImport`), tasas propias y la
    // marca de pagos legacy consumidos (`migrations`).
    await this.db.payments.where('tripId').equals(tripId).delete();
    await this.db.commonFunds.delete(tripId);
    await this.db.tripExchangeRates.delete(tripId);
    await this.db.migrations
      .where('[sourceKey+checksum]')
      .between(
        [FINANCE_PAYMENTS_MIGRATION_SOURCE, `${tripId}:`],
        [FINANCE_PAYMENTS_MIGRATION_SOURCE, `${tripId}:\uffff`],
      )
      .delete();
  }
}

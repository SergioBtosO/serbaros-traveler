import { Injectable, inject } from '@angular/core';
import { FinanceDbTables } from '@/shared/infrastructure/db/finance-tables';
import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { TripId } from '@/shared/kernel/domain/ids';
import { PaymentRepository } from '../../application/finance-ports';
import type { Payment, PaymentId } from '../../domain/payment';
import { toPayment, toPaymentRecord } from './finance-record-mappers';

/**
 * Adaptador Dexie de `PaymentRepository` (tabla `payments`, índice `tripId`). Control optimista
 * (O2) al guardar; los registros ilegibles se omiten al leer sin reescribirlos.
 */
@Injectable()
export class DexiePaymentRepository extends PaymentRepository {
  private readonly tables = inject(FinanceDbTables);

  async get(id: PaymentId): Promise<Payment | null> {
    const record = await this.tables.payments.get(id);
    return record ? toPayment(record) : null;
  }

  async listByTrip(tripId: TripId): Promise<readonly Payment[]> {
    const records = await this.tables.payments.where('tripId').equals(tripId).toArray();
    return records
      .map(toPayment)
      .filter((p): p is Payment => p !== null)
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.meta.createdAt.localeCompare(b.meta.createdAt) ||
          a.id.localeCompare(b.id),
      );
  }

  async save(payment: Payment): Promise<void> {
    const table = this.tables.payments;
    await table.db.transaction('rw', table, async () => {
      const stored = await table.get(payment.id);
      if ((stored?.version ?? 0) !== payment.meta.version - 1) {
        throw new ConcurrencyConflictError('Payment', payment.id);
      }
      await table.put(toPaymentRecord(payment));
    });
  }

  async delete(id: PaymentId): Promise<void> {
    await this.tables.payments.delete(id);
  }
}

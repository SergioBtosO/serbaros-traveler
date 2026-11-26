import { Injectable, inject } from '@angular/core';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { TravelerDb } from './traveler-db';

/**
 * Adaptador de TransactionRunner (ADR-009, O2): una transacción `rw` de Dexie sobre todas las tablas
 * de TravelerDb. Los repositorios que se usan dentro comparten la misma conexión, así que Dexie los
 * incluye en la transacción sin pasarles nada. Si `work` lanza, Dexie deshace todo lo escrito.
 * Las transacciones anidadas reutilizan la exterior.
 */
@Injectable()
export class DexieTransactionRunner extends TransactionRunner {
  private readonly db = inject(TravelerDb);

  run<T>(work: () => Promise<T>): Promise<T> {
    return this.db.transaction('rw', this.db.tables, work);
  }
}

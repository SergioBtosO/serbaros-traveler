import { TransactionRunner } from '../application/transaction-runner';

/**
 * Doble de TransactionRunner para tests de casos de uso con repositorios en memoria: ejecuta `work`
 * sin transacción y cuenta las llamadas. La atomicidad real se prueba con DexieTransactionRunner.
 */
export class ImmediateTransactionRunner extends TransactionRunner {
  runs = 0;
  async run<T>(work: () => Promise<T>): Promise<T> {
    this.runs += 1;
    return work();
  }
}

/**
 * Puerto de salida: atomicidad local entre raíces (hexagonal-architecture §7, ADR-009, O2).
 * `run` ejecuta `work` en una sola transacción de lectura y escritura: si `work` lanza, no queda
 * escrito nada de lo que hizo. Adaptador V1: DexieTransactionRunner.
 *
 * Regla: dentro de `work` solo se espera a los repositorios. Nada de red, canvas, FileReader ni
 * temporizadores: la transacción de IndexedDB se cerraría a mitad. Comprimir o geocodificar se hace antes.
 */
export abstract class TransactionRunner {
  abstract run<T>(work: () => Promise<T>): Promise<T>;
}

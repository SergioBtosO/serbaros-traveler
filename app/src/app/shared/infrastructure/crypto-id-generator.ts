import { IdGenerator } from '../kernel/application/id-generator';

/** Adaptador de IdGenerator con `crypto.randomUUID()` (ADR-019). */
export class CryptoIdGenerator extends IdGenerator {
  next(): string {
    return crypto.randomUUID();
  }
}

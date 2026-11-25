/** Puerto de salida: genera UUID en el cliente (ADR-019). */
export abstract class IdGenerator {
  abstract next(): string;
}

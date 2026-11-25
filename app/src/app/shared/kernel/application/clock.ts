import type { Instant, LocalDate } from '../domain/time';

/** Puerto de salida: el tiempo entra al núcleo solo por aquí (DR-03, ADR-019). */
export abstract class Clock {
  abstract now(): Instant;
  abstract today(): LocalDate;
}

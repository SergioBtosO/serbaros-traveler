import { Clock } from '../application/clock';
import type { Instant, LocalDate } from '../domain/time';

/** Doble de prueba de Clock con un instante fijo. */
export class FixedClock extends Clock {
  constructor(private instant = '2026-11-25T10:00:00.000Z') {
    super();
  }
  set(instant: string): void {
    this.instant = instant;
  }
  now(): Instant {
    return this.instant as Instant;
  }
  today(): LocalDate {
    return this.instant.slice(0, 10) as LocalDate;
  }
}

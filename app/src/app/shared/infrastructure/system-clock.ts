import { Clock } from '../kernel/application/clock';
import type { Instant, LocalDate } from '../kernel/domain/time';

/** Adaptador de Clock con el reloj del sistema. `today()` usa la fecha local del dispositivo. */
export class SystemClock extends Clock {
  now(): Instant {
    return new Date().toISOString() as Instant;
  }
  today(): LocalDate {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` as LocalDate;
  }
}

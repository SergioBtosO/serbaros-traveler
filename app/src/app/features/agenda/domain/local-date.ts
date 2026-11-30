import { parseLocalDate, type LocalDate } from '@/shared/kernel/domain/time';

/*
 * Aritmética de fechas de negocio (`LocalDate`, ADR-019). Todo se calcula en UTC sobre la fecha sin
 * hora, así que el resultado no depende de la zona horaria del dispositivo ni del cambio de horario.
 * La única fecha que depende de la zona es «hoy», y entra por `Clock.today()` (zona del dispositivo).
 */

function toUtc(date: LocalDate): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): LocalDate {
  return new Date(ms).toISOString().slice(0, 10) as LocalDate;
}

/** `date` más `days` días naturales (negativo para restar). */
export function addDays(date: LocalDate, days: number): LocalDate {
  return fromUtc(toUtc(date) + days * 86_400_000);
}

/** Día de la semana con el lunes como 0 (calendario español). */
export function weekdayIndex(date: LocalDate): number {
  return (new Date(toUtc(date)).getUTCDay() + 6) % 7;
}

/** Lunes de la semana de `date`. */
export function startOfWeek(date: LocalDate): LocalDate {
  return addDays(date, -weekdayIndex(date));
}

/** Primer día del mes de `date`. */
export function startOfMonth(date: LocalDate): LocalDate {
  return `${date.slice(0, 7)}-01` as LocalDate;
}

/** Primer día del mes siguiente (`delta = 1`) o anterior (`delta = -1`). */
export function addMonths(date: LocalDate, delta: number): LocalDate {
  const [y, m] = date.split('-').map(Number) as [number, number];
  return fromUtc(Date.UTC(y, m - 1 + delta, 1));
}

/** Número de días del mes de `date`. */
export function daysInMonth(date: LocalDate): number {
  const [y, m] = date.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** `YYYY-MM-DD` válido o `null` (re-exporta la validación del kernel para la feature). */
export const localDateOrNull = (value: string | null | undefined): LocalDate | null =>
  value ? parseLocalDate(value) : null;

import { domainError, type DomainError } from './domain-error';
import { err, ok, type Result } from './result';
import { daysBetween, type LocalDate } from './time';

/**
 * Rango de fechas de negocio (RN-02). Los extremos son opcionales mientras el viaje tenga «Fechas por
 * definir» (RN-08): el legacy acepta `startDate` o `endDate` vacíos. Si están los dos, `start ≤ end`.
 */
export interface DateRange {
  readonly start: LocalDate | null;
  readonly end: LocalDate | null;
}

export const UNDEFINED_DATES: DateRange = { start: null, end: null };

export function dateRange(
  start: LocalDate | null,
  end: LocalDate | null,
): Result<DateRange, DomainError> {
  if (start && end && end < start) {
    return err(
      domainError(
        'DATE_RANGE_END_BEFORE_START',
        'La fecha de regreso no puede ser anterior a la de inicio',
      ),
    );
  }
  return ok({ start, end });
}

/** Días naturales del rango (`end − start`), o `null` si falta algún extremo. */
export function rangeLengthInDays(range: DateRange): number | null {
  return range.start && range.end ? daysBetween(range.start, range.end) : null;
}

/** Estado temporal del viaje (RN-08). */
export type TripTimeStatus =
  | { readonly kind: 'undefined' }
  | { readonly kind: 'upcoming'; readonly daysLeft: number }
  | { readonly kind: 'ongoing' }
  | { readonly kind: 'finished' };

/**
 * Paridad con `renderTripSummaryPanel` (legacy l. 7748–7766): sin inicio, «Fechas por definir»; antes
 * del inicio, «Faltan N días»; hasta el regreso (o hasta el propio inicio si no hay regreso), «Viaje en
 * curso»; después, «Viaje finalizado».
 */
export function tripTimeStatus(range: DateRange, today: LocalDate): TripTimeStatus {
  if (!range.start) return { kind: 'undefined' };
  const daysLeft = daysBetween(today, range.start);
  if (daysLeft > 0) return { kind: 'upcoming', daysLeft };
  return today <= (range.end ?? range.start) ? { kind: 'ongoing' } : { kind: 'finished' };
}

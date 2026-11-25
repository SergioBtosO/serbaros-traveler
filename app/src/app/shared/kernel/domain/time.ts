/** Instante UTC en ISO 8601 (auditoría: createdAt, updatedAt). ADR-019. */
export type Instant = string & { readonly __brand: 'Instant' };
/** Fecha de negocio sin zona, `YYYY-MM-DD`. ADR-019. */
export type LocalDate = string & { readonly __brand: 'LocalDate' };

const LOCAL_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

export function parseLocalDate(value: string): LocalDate | null {
  if (!LOCAL_DATE.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d ? (value as LocalDate) : null;
}

export function parseInstant(value: string): Instant | null {
  return INSTANT.test(value) && !Number.isNaN(Date.parse(value)) ? (value as Instant) : null;
}

/** Días naturales de `from` a `to` (negativo si `to` es anterior). Sin zona horaria: son fechas de negocio. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  const utc = (date: LocalDate): number => {
    const [y, m, d] = date.split('-').map(Number) as [number, number, number];
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

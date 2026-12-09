import type { LocalDate } from '@/shared/kernel/domain/time';
import { formatTripAmount, membersLabel, tripDateLabel } from './trip-format';

const d = (value: string) => value as LocalDate;

describe('Formato de la tarjeta de viaje (m5, paridad con el legacy)', () => {
  it('fechas cortas o «Fechas por definir» si falta alguna', () => {
    expect(tripDateLabel(d('2026-12-09'), d('2026-12-16'))).toBe('09/12/2026 – 16/12/2026');
    expect(tripDateLabel(d('2026-12-09'), null)).toBe('Fechas por definir');
    expect(tripDateLabel(null, null)).toBe('Fechas por definir');
  });

  it('importes en la moneda del viaje con separador de miles y ,00 en EUR/USD', () => {
    expect(formatTripAmount(0, 'EUR')).toBe('0,00\u00a0€');
    expect(formatTripAmount(100_000, 'USD')).toBe('1.080,00\u00a0US$');
    expect(formatTripAmount(100_000, 'COP')).toBe('4.650.000\u00a0COP');
  });

  it('integrantes registrados sobre el máximo, o el rango si aún no hay', () => {
    expect(membersLabel(3, 2, 8)).toBe('3 / 8 integrantes');
    expect(membersLabel(0, 2, 8)).toBe('Sin integrantes (2–8)');
  });
});

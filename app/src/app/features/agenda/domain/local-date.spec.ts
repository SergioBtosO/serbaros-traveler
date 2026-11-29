import type { LocalDate } from '@/shared/kernel/domain/time';
import {
  addDays,
  addMonths,
  daysInMonth,
  startOfMonth,
  startOfWeek,
  weekdayIndex,
} from './local-date';

const d = (value: string) => value as LocalDate;

describe('Fechas de negocio de la agenda', () => {
  it('suma y resta días cruzando meses, años y el cambio de horario', () => {
    expect(addDays(d('2027-03-27'), 2)).toBe('2027-03-29');
    expect(addDays(d('2027-10-30'), 2)).toBe('2027-11-01');
    expect(addDays(d('2027-12-31'), 1)).toBe('2028-01-01');
    expect(addDays(d('2028-03-01'), -1)).toBe('2028-02-29');
  });

  it('la semana empieza en lunes', () => {
    expect(weekdayIndex(d('2027-06-07'))).toBe(0);
    expect(weekdayIndex(d('2027-06-13'))).toBe(6);
    expect(startOfWeek(d('2027-06-13'))).toBe('2027-06-07');
  });

  it('navega por meses desde cualquier día', () => {
    expect(startOfMonth(d('2027-06-13'))).toBe('2027-06-01');
    expect(addMonths(d('2027-01-31'), 1)).toBe('2027-02-01');
    expect(addMonths(d('2027-01-15'), -1)).toBe('2026-12-01');
    expect(daysInMonth(d('2028-02-10'))).toBe(29);
    expect(daysInMonth(d('2027-02-10'))).toBe(28);
  });
});

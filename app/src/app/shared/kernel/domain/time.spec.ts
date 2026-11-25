import { daysBetween, parseInstant, parseLocalDate } from './time';
import { isUuid } from './id';
import { SequentialIdGenerator } from '../testing/sequential-id-generator';
import { FixedClock } from '../testing/fixed-clock';

describe('Kernel: tiempo e identificadores', () => {
  it('parseLocalDate acepta fechas reales YYYY-MM-DD', () => {
    expect(parseLocalDate('2026-11-25')).toBe('2026-11-25');
    expect(parseLocalDate('2028-02-29')).toBe('2028-02-29');
  });

  it('parseLocalDate rechaza fechas imposibles o con otro formato', () => {
    expect(parseLocalDate('2026-02-30')).toBeNull();
    expect(parseLocalDate('2027-02-29')).toBeNull();
    expect(parseLocalDate('25/11/2026')).toBeNull();
    expect(parseLocalDate('2026-11-25T10:00:00Z')).toBeNull();
  });

  it('parseInstant exige ISO UTC', () => {
    expect(parseInstant('2026-11-25T10:00:00.000Z')).toBe('2026-11-25T10:00:00.000Z');
    expect(parseInstant('2026-11-25T10:00:00+01:00')).toBeNull();
    expect(parseInstant('2026-11-25')).toBeNull();
  });

  it('los dobles de prueba son deterministas', () => {
    const ids = new SequentialIdGenerator();
    const a = ids.next();
    expect(isUuid(a)).toBe(true);
    expect(ids.next()).not.toBe(a);
    const clock = new FixedClock('2026-11-25T23:30:00.000Z');
    expect(clock.now()).toBe('2026-11-25T23:30:00.000Z');
    expect(clock.today()).toBe('2026-11-25');
  });
});

describe('daysBetween', () => {
  const d = (value: string) => parseLocalDate(value)!;
  it('cuenta días naturales, también al cruzar meses y años', () => {
    expect(daysBetween(d('2026-11-25'), d('2026-11-25'))).toBe(0);
    expect(daysBetween(d('2026-11-25'), d('2026-12-25'))).toBe(30);
    expect(daysBetween(d('2026-12-31'), d('2027-01-01'))).toBe(1);
    expect(daysBetween(d('2026-11-25'), d('2026-11-24'))).toBe(-1);
  });
  it('no se ve afectado por el cambio de hora', () => {
    expect(daysBetween(d('2026-03-28'), d('2026-03-30'))).toBe(2);
  });
});

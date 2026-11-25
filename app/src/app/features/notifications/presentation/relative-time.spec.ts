import { formatRelativeWhen } from './relative-time';

describe('formatRelativeWhen (m3)', () => {
  const now = '2026-11-25T12:00:00.000Z';

  it('muestra «ahora» para menos de un minuto', () => {
    expect(formatRelativeWhen('2026-11-25T11:59:40.000Z', now)).toBe('ahora');
  });

  it('muestra minutos y horas relativas dentro del día', () => {
    expect(formatRelativeWhen('2026-11-25T11:55:00.000Z', now)).toBe('hace 5 min');
    expect(formatRelativeWhen('2026-11-25T09:00:00.000Z', now)).toBe('hace 3 h');
  });

  it('formatea fecha corta cuando pasan 24 horas o más', () => {
    const formatted = formatRelativeWhen('2026-11-20T10:00:00.000Z', now);
    expect(formatted).toContain('20');
    expect(formatted).toMatch(/nov/i);
  });

  it('devuelve cadena vacía con fechas no válidas', () => {
    expect(formatRelativeWhen('no-fecha', now)).toBe('');
  });
});

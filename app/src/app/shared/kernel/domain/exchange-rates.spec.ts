import { convertMoney } from './exchange-rates';
import type { Money } from './money';
import { formatMoney } from './money-format';

const m = (amountMinor: number, currency: Money['currency']): Money => ({ amountMinor, currency });

describe('convertMoney (ADR-018, D-13)', () => {
  it('convierte con la tabla legacy-2026-11 y un único redondeo half-even (PRE-02)', () => {
    // 500000 COP / 4650 = 107,526881… → 107,53 EUR; × 1,08 = 116,129032… → 116,13 USD.
    expect(convertMoney(m(50_000_000, 'COP'), 'EUR')).toEqual(m(10_753, 'EUR'));
    expect(convertMoney(m(50_000_000, 'COP'), 'USD')).toEqual(m(11_613, 'USD'));
    // Sin D-02: 450000 COP → 96,77 EUR y 104,52 USD.
    expect(convertMoney(m(45_000_000, 'COP'), 'EUR')).toEqual(m(9_677, 'EUR'));
    expect(convertMoney(m(45_000_000, 'COP'), 'USD')).toEqual(m(10_452, 'USD'));
  });

  it('PRE-03: la meta de 3240 USD son 3000 EUR exactos', () => {
    expect(convertMoney(m(324_000, 'USD'), 'EUR')).toEqual(m(300_000, 'EUR'));
    expect(convertMoney(m(100, 'EUR'), 'COP')).toEqual(m(465_000, 'COP'));
  });

  it('desempata half-even y conserva la moneda si no hay que convertir', () => {
    // 1 céntimo de USD = 0,925925… céntimos de EUR → 1; 3 céntimos de COP ≈ 0,000645 EUR → 0.
    expect(convertMoney(m(1, 'USD'), 'EUR')).toEqual(m(1, 'EUR'));
    expect(convertMoney(m(3, 'COP'), 'EUR')).toEqual(m(0, 'EUR'));
    // 0,54 USD = 0,5 EUR exactos.
    expect(convertMoney(m(54, 'USD'), 'EUR')).toEqual(m(50, 'EUR'));
    const same = m(12_345, 'EUR');
    expect(convertMoney(same, 'EUR')).toBe(same);
    expect(convertMoney(m(-10_800, 'USD'), 'EUR')).toEqual(m(-10_000, 'EUR'));
  });
});

describe('formatMoney (R8)', () => {
  it('EUR y USD con 2 decimales y coma; COP sin decimales y con miles', () => {
    expect(formatMoney(m(67_300, 'EUR'))).toBe('€673,00');
    expect(formatMoney(m(120_200, 'EUR'))).toBe('€1202,00');
    expect(formatMoney(m(11_613, 'USD'))).toBe('$116,13');
    expect(formatMoney(m(50_000_000, 'COP'))).toBe('$500.000 COP');
  });
});

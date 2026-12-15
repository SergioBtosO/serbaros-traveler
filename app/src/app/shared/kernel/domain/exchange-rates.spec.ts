import { convertMoney } from './exchange-rates';
import type { Money } from './money';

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

  it('ADR-024: convierte con tasas de referencia para monedas ampliadas (GBP, JPY, MXN)', () => {
    // 1 EUR = 0,85 GBP → 85 GBP = 100 EUR
    expect(convertMoney(m(8_500, 'GBP'), 'EUR')).toEqual(m(10_000, 'EUR'));
    // 1 EUR = 165 JPY → 16.500 JPY (amountMinor 1_650_000) = 100 EUR
    expect(convertMoney(m(1_650_000, 'JPY'), 'EUR')).toEqual(m(10_000, 'EUR'));
    // 100 EUR = 2.150 MXN
    expect(convertMoney(m(10_000, 'EUR'), 'MXN')).toEqual(m(215_000, 'MXN'));
  });
});

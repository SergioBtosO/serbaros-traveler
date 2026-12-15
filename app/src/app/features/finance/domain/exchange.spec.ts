import type { Currency } from '@/shared/kernel/domain/currency';
import { LEGACY_2026_11, type AppliedExchangeRate } from '@/shared/kernel/domain/exchange-rates';
import type { Money } from '@/shared/kernel/domain/money';
import {
  applyRate,
  formatRateDecimal,
  parseDecimalRateToFraction,
  parseRateFraction,
  rateBetween,
  toCalculationCurrency,
  tripRateTable,
} from './exchange';

const m = (amountMinor: number, currency: Currency): Money => ({ amountMinor, currency });

describe('Conversión con la tasa aplicada (D-48, D-13 R2)', () => {
  it('la tasa entre dos monedas sale de la tabla como fracción exacta en texto', () => {
    expect(rateBetween(LEGACY_2026_11, 'COP', 'EUR')).toEqual({
      tableVersion: 'legacy-2026-11',
      from: 'COP',
      to: 'EUR',
      rate: '1/4650',
    });
    expect(rateBetween(LEGACY_2026_11, 'EUR', 'USD').rate).toBe('108/100');
    expect(rateBetween(LEGACY_2026_11, 'EUR', 'EUR').rate).toBe('1/1');
  });

  it('convierte con un único redondeo half-even (BAL-03: 100.000 COP = 21,51 €)', () => {
    const rate = rateBetween(LEGACY_2026_11, 'COP', 'EUR');
    expect(applyRate(m(10_000_000, 'COP'), rate)).toEqual(m(2_151, 'EUR'));
    // 0,125 € → 12,5 céntimos → 12 (par); 0,135 → 14.
    const half: AppliedExchangeRate = { tableVersion: 't', from: 'USD', to: 'EUR', rate: '1/2' };
    expect(applyRate(m(25, 'USD'), half).amountMinor).toBe(12);
    expect(applyRate(m(27, 'USD'), half).amountMinor).toBe(14);
  });

  it('no aplica una tasa de otra moneda', () => {
    expect(() => applyRate(m(100, 'USD'), rateBetween(LEGACY_2026_11, 'COP', 'EUR'))).toThrow();
  });

  it('lee fracciones válidas y rechaza las que no lo son', () => {
    expect(parseRateFraction('108/100')).toEqual({ numerator: 108n, denominator: 100n });
    for (const bad of ['', '1/0', '0/1', '-1/2', 'a/b', '1.5/2', '12']) {
      expect(parseRateFraction(bad)).toBeNull();
    }
  });

  it('a EUR: con la tasa guardada si la hay; si no, con la tabla de respaldo', () => {
    const own: AppliedExchangeRate = { tableVersion: 'v', from: 'USD', to: 'EUR', rate: '1/2' };
    expect(toCalculationCurrency(m(1_000, 'USD'), own, LEGACY_2026_11)).toEqual(m(500, 'EUR'));
    // 10 $ / 1,08 = 9,259… → 9,26 €
    expect(toCalculationCurrency(m(1_000, 'USD'), null, LEGACY_2026_11)).toEqual(m(926, 'EUR'));
    // Una tasa guardada de otra moneda (dato corrupto) no se usa.
    const wrong: AppliedExchangeRate = { ...own, from: 'COP' };
    expect(toCalculationCurrency(m(1_000, 'USD'), wrong, LEGACY_2026_11)).toEqual(m(926, 'EUR'));
  });

  it('la tabla de un viaje con tasas propias admite mapa parcial y hereda referencia (ADR-024)', () => {
    const table = tripRateTable('viaje-v2', { USD: '11/10', COP: '4000/1' });
    expect(table?.version).toBe('viaje-v2');
    expect(rateBetween(table!, 'COP', 'EUR').rate).toBe('1/4000');
    expect(rateBetween(table!, 'EUR', 'JPY').rate).toBe('165/1');

    const partial = tripRateTable('viaje-v3', { JPY: '170/1' });
    expect(rateBetween(partial!, 'EUR', 'JPY').rate).toBe('170/1');
    expect(rateBetween(partial!, 'EUR', 'USD').rate).toBe('108/100');

    expect(tripRateTable('empty', {})).toBeNull();
    expect(tripRateTable('x', { USD: '0/1', COP: '1/1' })).toBeNull();
    expect(tripRateTable('bad', { XYZ: '2/1' } as never)).toBeNull();
  });

  it('convierte tasas decimales de entrada en fracciones exactas (hasta 6 decimales)', () => {
    expect(parseDecimalRateToFraction('1,08')).toBe('108/100');
    expect(parseDecimalRateToFraction('4650')).toBe('4650/1');
    expect(parseDecimalRateToFraction('1.123456')).toBe('1123456/1000000');
    for (const bad of ['', '0', '0.00', '-1.2', '1.1234567', 'abc']) {
      expect(parseDecimalRateToFraction(bad)).toBeNull();
    }
    expect(formatRateDecimal('108/100')).toBe('1.08');
    expect(formatRateDecimal('4650/1')).toBe('4650');
  });
});

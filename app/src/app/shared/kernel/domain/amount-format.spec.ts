import type { Money } from './money';
import { formatAmount } from './money-format';

const m = (amountMinor: number, currency: Money['currency']): Money => ({ amountMinor, currency });
/** `Intl` separa el importe del símbolo con un espacio de no separación (U+00A0). */
const nb = (text: string) => text.replace(/ /g, ' ');

describe('formatAmount (D-50)', () => {
  it('es-ES, símbolo detrás y dos decimales en EUR y USD', () => {
    expect(formatAmount(m(29_000, 'EUR'))).toBe(nb('290,00 €'));
    expect(formatAmount(m(67_300, 'EUR'))).toBe(nb('673,00 €'));
    expect(formatAmount(m(11_613, 'USD'))).toBe(nb('116,13 US$'));
  });

  it('separador de miles de es-ES: ninguno con 4 cifras, punto desde 5', () => {
    expect(formatAmount(m(120_200, 'EUR'))).toBe(nb('1.202,00 €'));
    expect(formatAmount(m(1_234_550, 'EUR'))).toBe(nb('12.345,50 €'));
  });

  it('COP sin decimales (D-13, R8), redondeo half-even', () => {
    expect(formatAmount(m(50_000_000, 'COP'))).toBe(nb('500.000 COP'));
    expect(formatAmount(m(50, 'COP'))).toBe(nb('0 COP'));
    expect(formatAmount(m(150, 'COP'))).toBe(nb('2 COP'));
  });

  it('forma compacta del dashboard y las tarjetas: sin decimales, half-even', () => {
    expect(formatAmount(m(29_000, 'EUR'), { compact: true })).toBe(nb('290 €'));
    expect(formatAmount(m(29_050, 'EUR'), { compact: true })).toBe(nb('290 €'));
    expect(formatAmount(m(29_150, 'EUR'), { compact: true })).toBe(nb('292 €'));
    expect(formatAmount(m(29_051, 'EUR'), { compact: true })).toBe(nb('291 €'));
    expect(formatAmount(m(11_613, 'USD'), { compact: true })).toBe(nb('116 US$'));
  });

  it('negativos y cero, sin «-0»', () => {
    expect(formatAmount(m(-350, 'EUR'))).toBe(nb('-3,50 €'));
    expect(formatAmount(m(0, 'EUR'))).toBe(nb('0,00 €'));
    expect(formatAmount(m(-40, 'EUR'), { compact: true })).toBe(nb('0 €'));
  });

  it('ADR-024: JPY y CLP sin decimales; GBP y MXN con dos decimales', () => {
    expect(formatAmount(m(1_650_000, 'JPY'))).toBe(nb('16.500 JPY'));
    expect(formatAmount(m(105_000, 'CLP'))).toBe(nb('1.050 CLP'));
    expect(formatAmount(m(8_550, 'GBP'))).toBe(nb('85,50 GBP'));
    expect(formatAmount(m(21_525, 'MXN'))).toBe(nb('215,25 MXN'));
  });
});

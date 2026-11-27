import type { Currency } from './currency';
import type { Money } from './money';

/**
 * Tabla de tasas fija (ADR-018): cuántas unidades de cada moneda vale 1 EUR. Las tasas son decimales
 * exactos escritos como fracción (`numerator / denominator`) para operar en enteros.
 */
export interface ExchangeRateTable {
  readonly version: string;
  readonly rates: Readonly<
    Record<Currency, { readonly numerator: bigint; readonly denominator: bigint }>
  >;
}

/** Tabla `legacy-2026-11` (legacy `CURRENCY_RATES`, l. 5435): 1 EUR = 1,08 USD = 4650 COP. */
export const LEGACY_2026_11: ExchangeRateTable = {
  version: 'legacy-2026-11',
  rates: {
    EUR: { numerator: 1n, denominator: 1n },
    USD: { numerator: 108n, denominator: 100n },
    COP: { numerator: 4650n, denominator: 1n },
  },
};

/** División entera con redondeo half-even (D-13, R2). `denominator` > 0. */
function divideHalfEven(numerator: bigint, denominator: bigint): bigint {
  const negative = numerator < 0n;
  const n = negative ? -numerator : numerator;
  const quotient = n / denominator;
  const remainder = n % denominator;
  const twice = remainder * 2n;
  let rounded = quotient;
  if (twice > denominator || (twice === denominator && quotient % 2n === 1n)) rounded += 1n;
  return negative ? -rounded : rounded;
}

/**
 * Convierte un importe a otra moneda con la tabla, en aritmética entera y con un único redondeo
 * half-even a céntimos (D-13, R2: una sola vez por importe). Misma moneda: el mismo importe.
 */
export function convertMoney(
  value: Money,
  to: Currency,
  table: ExchangeRateTable = LEGACY_2026_11,
): Money {
  if (value.currency === to) return value;
  const from = table.rates[value.currency];
  const target = table.rates[to];
  // value / rate(from) × rate(to), con las fracciones de ambas tasas.
  const numerator = BigInt(value.amountMinor) * target.numerator * from.denominator;
  const denominator = target.denominator * from.numerator;
  return { amountMinor: Number(divideHalfEven(numerator, denominator)) + 0, currency: to };
}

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

/**
 * Tasa con que se convirtió un importe (**D-48**): cada gasto, pago o aporte la guarda junto a su
 * moneda, para que cambiar después las tasas del viaje no mueva lo ya registrado. `tableVersion` es la
 * `version` de la tabla usada (`legacy-2026-11` o la del viaje). La fracción va en texto porque `bigint`
 * no se serializa en JSON ni en IndexedDB.
 */
export interface AppliedExchangeRate {
  readonly tableVersion: string;
  readonly from: Currency;
  readonly to: Currency;
  /** Unidades de `to` por unidad de `from`, como fracción exacta en texto (`"108/100"`). */
  readonly rate: string;
}

/**
 * Tabla `legacy-2026-11` (legacy `CURRENCY_RATES`, l. 5435; ampliada por ADR-024): EUR = 1, USD = 1,08
 * y COP = 4650 se conservan exactos; las demás monedas parten de tasas de referencia editables.
 */
export const LEGACY_2026_11: ExchangeRateTable = {
  version: 'legacy-2026-11',
  rates: {
    EUR: { numerator: 1n, denominator: 1n },
    USD: { numerator: 108n, denominator: 100n },
    COP: { numerator: 4650n, denominator: 1n },
    GBP: { numerator: 85n, denominator: 100n },
    MXN: { numerator: 215n, denominator: 10n },
    JPY: { numerator: 165n, denominator: 1n },
    CHF: { numerator: 94n, denominator: 100n },
    CAD: { numerator: 150n, denominator: 100n },
    BRL: { numerator: 63n, denominator: 10n },
    ARS: { numerator: 1100n, denominator: 1n },
    CLP: { numerator: 1050n, denominator: 1n },
    PEN: { numerator: 405n, denominator: 100n },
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

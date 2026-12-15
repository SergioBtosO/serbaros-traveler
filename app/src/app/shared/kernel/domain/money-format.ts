/// <reference lib="es2023.intl" />
// `useGrouping: 'always'` (Intl.NumberFormat v3) solo está tipado en es2023.intl; el resto del
// proyecto sigue en ES2022.
import { CURRENCIES, CURRENCY_META, type Currency } from './currency';
import { MONEY_SCALE, roundHalfEven, type Money } from './money';

/** Decimales que se muestran por moneda (D-13, R8, ADR-024): 0 en COP/JPY/CLP, 2 en el resto. */
export const DISPLAY_DECIMALS: Readonly<Record<Currency, number>> = Object.fromEntries(
  CURRENCIES.map((c) => [c, CURRENCY_META[c].displayDecimals]),
) as Readonly<Record<Currency, number>>;

/** Opciones de `formatAmount`. */
export interface AmountFormatOptions {
  /**
   * Forma compacta, sin decimales («290 €»): solo en el dashboard y las tarjetas (D-50). Redondea
   * half-even a unidades (D-13).
   */
  readonly compact?: boolean;
}

const AMOUNT_FORMATTERS = new Map<string, Intl.NumberFormat>();

function amountFormatter(currency: Currency, decimals: number): Intl.NumberFormat {
  const key = `${currency}:${decimals}`;
  let formatter = AMOUNT_FORMATTERS.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency,
      useGrouping: 'always',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    AMOUNT_FORMATTERS.set(key, formatter);
  }
  return formatter;
}

/**
 * **D-50**: formato único de importes con `Intl`, locale es-ES y el símbolo detrás: «290,00 €»,
 * «116,13 US$» y «500.000 COP». Dos decimales en EUR y USD; COP sin decimales (D-13, R8). Con
 * `compact`, sin decimales («290 €»), solo para el dashboard y las tarjetas. El espacio antes del
 * símbolo es el de no separación (U+00A0) que pone `Intl`, para que el importe no se parta. Siempre
 * usa separador de miles, también con 4 cifras («1.202,00 €», **D-66**, enmienda D-50). El redondeo
 * a lo que se muestra es half-even (D-13) y se hace en enteros, antes de dar formato. Solo para
 * presentar.
 */
export function formatAmount(value: Money, options: AmountFormatOptions = {}): string {
  const decimals = options.compact ? 0 : DISPLAY_DECIMALS[value.currency];
  const minorPerShown = 10 ** (MONEY_SCALE - decimals);
  const shown = roundHalfEven(value.amountMinor / minorPerShown) + 0;
  return amountFormatter(value.currency, decimals).format(shown / 10 ** decimals);
}

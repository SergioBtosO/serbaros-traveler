import type { Currency } from './currency';
import { MONEY_SCALE, roundHalfEven, toDecimal, type Money } from './money';

/** Decimales que se muestran por moneda (D-13, R8): 2 en EUR y USD, 0 en COP. */
export const DISPLAY_DECIMALS: Readonly<Record<Currency, number>> = { EUR: 2, USD: 2, COP: 0 };

const FORMATTERS: Readonly<Record<Currency, Intl.NumberFormat>> = {
  EUR: new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  USD: new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  COP: new Intl.NumberFormat('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
};

/**
 * Formato de importes anterior a D-50 (símbolo delante). Lo usan aún los fixtures de S00 (`v1Display`)
 * y las pantallas de S04–S05; la fase 2 de S06 lo sustituye por `formatAmount` (S06-arranque.md §5).
 *
 * Importe para mostrar (fixtures de S00, `v1Display`): «€673,00», «$116,13» y «$500.000 COP». Sin
 * separador de miles en cifras de 4 dígitos en EUR y USD (Intl es-ES). Solo para presentar.
 */
export function formatMoney(value: Money): string {
  const number = FORMATTERS[value.currency].format(toDecimal(value));
  if (value.currency === 'EUR') return `€${number}`;
  if (value.currency === 'USD') return `$${number}`;
  return `$${number} COP`;
}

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
 * símbolo es el de no separación (U+00A0) que pone `Intl`, para que el importe no se parta. Como en
 * es-ES, las cifras de 4 dígitos van sin separador de miles («1202,00 €»). El redondeo a lo que se
 * muestra es half-even (D-13) y se hace en enteros, antes de dar formato. Solo para presentar.
 */
export function formatAmount(value: Money, options: AmountFormatOptions = {}): string {
  const decimals = options.compact ? 0 : DISPLAY_DECIMALS[value.currency];
  const minorPerShown = 10 ** (MONEY_SCALE - decimals);
  const shown = roundHalfEven(value.amountMinor / minorPerShown) + 0;
  return amountFormatter(value.currency, decimals).format(shown / 10 ** decimals);
}

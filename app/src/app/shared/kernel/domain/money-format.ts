import type { Currency } from './currency';
import { toDecimal, type Money } from './money';

/** Decimales que se muestran por moneda (D-13, R8): 2 en EUR y USD, 0 en COP. */
export const DISPLAY_DECIMALS: Readonly<Record<Currency, number>> = { EUR: 2, USD: 2, COP: 0 };

const FORMATTERS: Readonly<Record<Currency, Intl.NumberFormat>> = {
  EUR: new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  USD: new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  COP: new Intl.NumberFormat('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
};

/**
 * Importe para mostrar (fixtures de S00, `v1Display`): «€673,00», «$116,13» y «$500.000 COP». Sin
 * separador de miles en cifras de 4 dígitos en EUR y USD (Intl es-ES). Solo para presentar.
 */
export function formatMoney(value: Money): string {
  const number = FORMATTERS[value.currency].format(toDecimal(value));
  if (value.currency === 'EUR') return `€${number}`;
  if (value.currency === 'USD') return `$${number}`;
  return `$${number} COP`;
}

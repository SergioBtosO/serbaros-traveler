import {
  NON_BASE_CURRENCIES,
  type Currency,
  type NonBaseCurrency,
} from '@/shared/kernel/domain/currency';
import {
  LEGACY_2026_11,
  type AppliedExchangeRate,
  type ExchangeRateTable,
} from '@/shared/kernel/domain/exchange-rates';
import type { Money } from '@/shared/kernel/domain/money';

/**
 * Conversión de finance con la tasa aplicada (**D-48**, ADR-018). Saldos y liquidación se calculan en
 * EUR, como el legacy; cada importe se convierte **una sola vez**, con redondeo half-even a céntimos y
 * antes de repartir (D-13, R2).
 */
export const CALCULATION_CURRENCY: Currency = 'EUR';

interface Fraction {
  readonly numerator: bigint;
  readonly denominator: bigint;
}

const FRACTION = /^(\d{1,18})\/(\d{1,18})$/;

/** Lee una tasa guardada (`"108/100"`). `null` si no es una fracción positiva. */
export function parseRateFraction(text: string): Fraction | null {
  const match = FRACTION.exec(text);
  if (!match) return null;
  const numerator = BigInt(match[1]);
  const denominator = BigInt(match[2]);
  return numerator > 0n && denominator > 0n ? { numerator, denominator } : null;
}

/** División entera con redondeo half-even (D-13, R2). `denominator` > 0. */
function divideHalfEven(numerator: bigint, denominator: bigint): bigint {
  const negative = numerator < 0n;
  const n = negative ? -numerator : numerator;
  const quotient = n / denominator;
  const twice = (n % denominator) * 2n;
  const rounded =
    twice > denominator || (twice === denominator && quotient % 2n === 1n)
      ? quotient + 1n
      : quotient;
  return negative ? -rounded : rounded;
}

/**
 * Tasa de `from` a `to` según la tabla (unidades de `to` por unidad de `from`), sin simplificar la
 * fracción, para que se lea igual que la tabla (`EUR → USD` = `"108/100"`).
 */
export function rateBetween(
  table: ExchangeRateTable,
  from: Currency,
  to: Currency,
): AppliedExchangeRate {
  const f = table.rates[from];
  const t = table.rates[to];
  const numerator = t.numerator * f.denominator;
  const denominator = t.denominator * f.numerator;
  return { tableVersion: table.version, from, to, rate: `${numerator}/${denominator}` };
}

/** Convierte con una tasa ya aplicada. Lanza si la tasa no es de la moneda del importe. */
export function applyRate(value: Money, rate: AppliedExchangeRate): Money {
  const fraction = parseRateFraction(rate.rate);
  if (value.currency !== rate.from || !fraction) {
    throw new Error(`Tasa ${rate.from}→${rate.to} no aplicable a ${value.currency}`);
  }
  if (rate.from === rate.to) return value;
  const amount = divideHalfEven(
    BigInt(value.amountMinor) * fraction.numerator,
    fraction.denominator,
  );
  return { amountMinor: Number(amount) + 0, currency: rate.to };
}

const isUsable = (value: Money, rate: AppliedExchangeRate | null): rate is AppliedExchangeRate =>
  rate !== null &&
  rate.from === value.currency &&
  rate.to === CALCULATION_CURRENCY &&
  parseRateFraction(rate.rate) !== null;

/**
 * Importe en EUR para calcular saldos. Con la tasa guardada si la hay (D-48: cambiar después las tasas
 * del viaje no lo mueve). Si no (lo registrado antes de S06, o un dato ilegible), con `fallback`.
 */
export function toCalculationCurrency(
  value: Money,
  stored: AppliedExchangeRate | null,
  fallback: ExchangeRateTable,
): Money {
  if (value.currency === CALCULATION_CURRENCY) return value;
  const rate = isUsable(value, stored)
    ? stored
    : rateBetween(fallback, value.currency, CALCULATION_CURRENCY);
  return applyRate(value, rate);
}

/**
 * Tasas propias de un viaje (D-48, ADR-024): unidades por 1 EUR, como fracción en texto.
 * Es un mapa parcial: cualquier moneda omitida hereda su referencia de `LEGACY_2026_11`.
 */
export type TripRates = Readonly<Partial<Record<NonBaseCurrency, string>>>;

const NON_BASE_SET: ReadonlySet<string> = new Set(NON_BASE_CURRENCIES);

const DECIMAL_RATE = /^(\d{1,12})(?:[.,](\d{1,6}))?$/;

/**
 * Convierte un número escrito por el usuario («1,08», «1.125», «4650») en una fracción exacta
 * («108/100», «1125/1000», «4650/1»). Admite hasta 6 decimales y exige valor > 0 (D-48).
 */
export function parseDecimalRateToFraction(raw: string): string | null {
  const match = DECIMAL_RATE.exec(raw.trim());
  if (!match) return null;
  const whole = match[1]!;
  const frac = match[2] ?? '';
  const numerator = BigInt(`${whole}${frac}`);
  if (numerator <= 0n) return null;
  const denominator = 10n ** BigInt(frac.length);
  return `${numerator}/${denominator}`;
}

/** Formatea una fracción exacta (`"108/100"`, `"4650/1"`) como decimal editable (`"1.08"`, `"4650"`). */
export function formatRateDecimal(fractionText: string): string {
  const f = parseRateFraction(fractionText);
  if (!f) return '';
  if (f.denominator === 1n) return f.numerator.toString();
  const scale = 1_000_000n;
  const scaled = divideHalfEven(f.numerator * scale, f.denominator);
  const whole = scaled / scale;
  const rem = (scaled % scale).toString().padStart(6, '0').replace(/0+$/, '');
  return rem ? `${whole}.${rem}` : whole.toString();
}

/**
 * Tabla de un viaje a partir de sus tasas (EUR siempre vale 1; monedas omitidas heredan
 * `LEGACY_2026_11`). `null` si está vacía o si alguna tasa/clave no es válida.
 */
export function tripRateTable(version: string, rates: TripRates): ExchangeRateTable | null {
  const entries = Object.entries(rates);
  if (entries.length === 0) return null;
  const parsed = new Map<NonBaseCurrency, Fraction>();
  for (const [currency, raw] of entries) {
    if (!NON_BASE_SET.has(currency) || typeof raw !== 'string') return null;
    const fraction = parseRateFraction(raw);
    if (!fraction) return null;
    parsed.set(currency as NonBaseCurrency, fraction);
  }
  const tableRates: Record<Currency, Fraction> = {
    ...LEGACY_2026_11.rates,
    EUR: { numerator: 1n, denominator: 1n },
  };
  for (const currency of NON_BASE_CURRENCIES) {
    const custom = parsed.get(currency);
    if (custom) tableRates[currency] = custom;
  }
  return { version, rates: tableRates };
}

/** La tabla que rige en un viaje: la suya o, sin tasas propias, la de referencia. */
export const tableInForce = (
  own: { readonly rates: TripRates; readonly meta: { readonly version: number } } | null,
): ExchangeRateTable =>
  (own && tripRateTable(`trip-${own.meta.version}`, own.rates)) ?? LEGACY_2026_11;

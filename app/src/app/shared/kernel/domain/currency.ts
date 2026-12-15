/** Monedas cerradas de V1 ampliadas por ADR-024 (amplía RN-04 / ADR-018). */
export const CURRENCIES = [
  'EUR',
  'USD',
  'COP',
  'GBP',
  'MXN',
  'JPY',
  'CHF',
  'CAD',
  'BRL',
  'ARS',
  'CLP',
  'PEN',
] as const;
export type Currency = (typeof CURRENCIES)[number];
export type NonBaseCurrency = Exclude<Currency, 'EUR'>;

export const NON_BASE_CURRENCIES: readonly NonBaseCurrency[] = CURRENCIES.filter(
  (c): c is NonBaseCurrency => c !== 'EUR',
);

export interface CurrencyMeta {
  readonly code: Currency;
  readonly name: string;
  readonly symbol: string;
  readonly displayDecimals: 0 | 2;
}

export const CURRENCY_META: Readonly<Record<Currency, CurrencyMeta>> = {
  EUR: { code: 'EUR', name: 'Euro', symbol: '€', displayDecimals: 2 },
  USD: { code: 'USD', name: 'Dólar estadounidense', symbol: '$', displayDecimals: 2 },
  COP: { code: 'COP', name: 'Peso colombiano', symbol: '$', displayDecimals: 0 },
  GBP: { code: 'GBP', name: 'Libra esterlina', symbol: '£', displayDecimals: 2 },
  MXN: { code: 'MXN', name: 'Peso mexicano', symbol: '$', displayDecimals: 2 },
  JPY: { code: 'JPY', name: 'Yen japonés', symbol: '¥', displayDecimals: 0 },
  CHF: { code: 'CHF', name: 'Franco suizo', symbol: 'CHF', displayDecimals: 2 },
  CAD: { code: 'CAD', name: 'Dólar canadiense', symbol: '$', displayDecimals: 2 },
  BRL: { code: 'BRL', name: 'Real brasileño', symbol: 'R$', displayDecimals: 2 },
  ARS: { code: 'ARS', name: 'Peso argentino', symbol: '$', displayDecimals: 2 },
  CLP: { code: 'CLP', name: 'Peso chileno', symbol: '$', displayDecimals: 0 },
  PEN: { code: 'PEN', name: 'Sol peruano', symbol: 'S/', displayDecimals: 2 },
};

/** Paso numérico para inputs decimales según los decimales visibles de la moneda. */
export function currencyInputStep(currency: Currency): '1' | '0.01' {
  return CURRENCY_META[currency].displayDecimals === 0 ? '1' : '0.01';
}

export const isCurrency = (value: unknown): value is Currency =>
  typeof value === 'string' && (CURRENCIES as readonly string[]).includes(value);

/** Valida un código de moneda sin distinguir mayúsculas. `null` si no está soportada. */
export function parseCurrency(value: string): Currency | null {
  const code = value.trim().toUpperCase();
  return isCurrency(code) ? code : null;
}

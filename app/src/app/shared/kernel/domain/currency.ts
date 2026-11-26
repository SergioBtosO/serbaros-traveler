/** Monedas de V1 (RN-04). Es un conjunto cerrado: añadir una exige ADR (ADR-018). */
export const CURRENCIES = ['EUR', 'USD', 'COP'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const isCurrency = (value: unknown): value is Currency =>
  typeof value === 'string' && (CURRENCIES as readonly string[]).includes(value);

/** Valida un código de moneda sin distinguir mayúsculas. `null` si no está soportada. */
export function parseCurrency(value: string): Currency | null {
  const code = value.trim().toUpperCase();
  return isCurrency(code) ? code : null;
}

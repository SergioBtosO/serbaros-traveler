import type { Currency } from './currency';
import { domainError, type DomainError } from './domain-error';
import { err, ok, type Result } from './result';

/** Escala de V1: 2 decimales en EUR, USD y COP (D-13, ADR-018). La UI muestra COP sin decimales. */
export const MONEY_SCALE = 2;
const FACTOR = 10 ** MONEY_SCALE;

/**
 * Importe exacto en unidades menores (céntimos) con su moneda (ADR-018). `amountMinor` es un entero
 * seguro: nunca se opera en coma flotante ni se mezclan monedas sin una conversión explícita.
 */
export interface Money {
  readonly amountMinor: number;
  readonly currency: Currency;
}

export function money(amountMinor: number, currency: Currency): Result<Money, DomainError> {
  if (!Number.isSafeInteger(amountMinor)) {
    return err(
      domainError('MONEY_NOT_INTEGER', 'El importe debe ser un entero en unidades menores'),
    );
  }
  // `+ 0` normaliza -0 a 0.
  return ok({ amountMinor: amountMinor + 0, currency });
}

export const zeroMoney = (currency: Currency): Money => ({ amountMinor: 0, currency });

/**
 * Redondeo half-even a entero (D-13). Tolera el error de representación binaria: 1,005 × 100 da
 * 100,49999… y se trata como un empate exacto.
 */
export function roundHalfEven(value: number): number {
  const floor = Math.floor(value);
  const diff = value - floor;
  if (Math.abs(diff - 0.5) < 1e-7) return floor % 2 === 0 ? floor : floor + 1;
  return Math.round(value);
}

/**
 * Convierte un importe decimal (los `number` del legacy, como 95 o 12,345) a `Money`, con redondeo
 * half-even a céntimos. El migrador informa de los importes que cambian al redondear (ADR-018).
 */
export function moneyFromDecimal(amount: number, currency: Currency): Result<Money, DomainError> {
  if (!Number.isFinite(amount)) {
    return err(domainError('MONEY_NOT_FINITE', 'El importe debe ser un número finito'));
  }
  return money(roundHalfEven(amount * FACTOR), currency);
}

/** Importe en unidades mayores, solo para presentar o exportar (nunca para calcular). */
export const toDecimal = (value: Money): number => value.amountMinor / FACTOR;

function sameCurrency(a: Money, b: Money): Result<true, DomainError> {
  return a.currency === b.currency
    ? ok(true)
    : err(
        domainError(
          'MONEY_CURRENCY_MISMATCH',
          `No se puede operar ${a.currency} con ${b.currency} sin convertir (ADR-018)`,
        ),
      );
}

export function addMoney(a: Money, b: Money): Result<Money, DomainError> {
  const check = sameCurrency(a, b);
  return check.ok ? money(a.amountMinor + b.amountMinor, a.currency) : check;
}

export function subtractMoney(a: Money, b: Money): Result<Money, DomainError> {
  const check = sameCurrency(a, b);
  return check.ok ? money(a.amountMinor - b.amountMinor, a.currency) : check;
}

/** Compara dos importes de la misma moneda: -1, 0 o 1. */
export function compareMoney(a: Money, b: Money): Result<number, DomainError> {
  const check = sameCurrency(a, b);
  return check.ok ? ok(Math.sign(a.amountMinor - b.amountMinor)) : check;
}

export const isNegativeMoney = (value: Money): boolean => value.amountMinor < 0;
export const isZeroMoney = (value: Money): boolean => value.amountMinor === 0;
export const moneyEquals = (a: Money, b: Money): boolean =>
  a.currency === b.currency && a.amountMinor === b.amountMinor;

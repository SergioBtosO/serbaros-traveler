import type { Currency } from '@/shared/kernel/domain/currency';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { convertMoney, type ExchangeRateTable } from '@/shared/kernel/domain/exchange-rates';
import { toDecimal, type Money } from '@/shared/kernel/domain/money';
import { DISPLAY_DECIMALS, formatAmount } from '@/shared/kernel/domain/money-format';
import { CALCULATION_CURRENCY } from '../domain/exchange';
import type { ExpenseCategory } from '../domain/finance-vocabulary';

export interface CategoryCopy {
  readonly label: string;
  readonly barClass: string;
}

export const EXPENSE_CATEGORY_COPY: Readonly<Record<ExpenseCategory, CategoryCopy>> = {
  lodging: { label: 'Alojamiento', barClass: 'bg-amber-500' },
  transport: { label: 'Transporte', barClass: 'bg-sky-500' },
  activities: { label: 'Actividades', barClass: 'bg-cyan-500' },
  food: { label: 'Comida', barClass: 'bg-orange-500' },
  other: { label: 'Otros', barClass: 'bg-slate-400' },
};

const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  FINANCE_TRIP_NOT_FOUND: 'Este viaje ya no existe.',
  TRIP_NOT_FOUND: 'Este viaje ya no existe.',
  PAYMENT_NEEDS_TWO_MEMBERS: 'Necesitas al menos 2 integrantes para registrar pagos.',
  PAYMENT_UNKNOWN_MEMBER: 'Quien paga o quien recibe debe pertenecer al viaje.',
  PAYMENT_SAME_MEMBER: 'Quien paga y quien recibe deben ser personas distintas.',
  PAYMENT_AMOUNT_NOT_POSITIVE: 'El importe debe ser mayor que 0.',
  PAYMENT_METHOD_INVALID: 'El medio de pago no es válido.',
  PAYMENT_NOTES_TOO_LONG: 'Las notas superan el máximo permitido.',
  PAYMENT_NOT_FOUND: 'Ese pago ya no existe: se ha recargado el balance.',
  BOOKING_TITLE_REQUIRED: 'El concepto es obligatorio.',
  BOOKING_TITLE_TOO_LONG: 'El concepto supera los 120 caracteres.',
  BOOKING_AMOUNT_NOT_POSITIVE: 'El importe debe ser mayor que 0.',
  BOOKING_PARTICIPANTS_REQUIRED: 'Selecciona al menos un integrante para repartir el gasto.',
  BOOKING_SPLIT_INVALID: 'El reparto desigual debe coincidir con los participantes seleccionados.',
  BOOKING_SPLIT_SHARES_INVALID: 'Cada parte debe ser mayor que 0 (máximo 1000).',
  BOOKING_SPLIT_EXACT_INVALID: 'Cada importe del reparto debe ser mayor que 0.',
  BOOKING_SPLIT_SUM_MISMATCH:
    'La suma de los importes del reparto debe coincidir con el total del gasto.',
  BOOKING_PAYER_INACTIVE: 'Un integrante dado de baja no puede ser el pagador.',
  BOOKING_PARTICIPANT_INACTIVE: 'Un integrante dado de baja no puede entrar en un reparto nuevo.',
  BOOKING_RECEIPT_NOT_STORED: 'No se pudo guardar el comprobante en este navegador.',
  FILE_TOO_LARGE: 'El recibo pesa más de 5 MB. Elige uno más ligero.',
  FILE_MIME_NOT_ALLOWED: 'El recibo tiene que ser una imagen JPEG, PNG o WebP, o un PDF.',
  FILE_MIME_MISMATCH: 'El archivo no es del tipo que dice ser. Prueba con otro.',
  FILE_QUOTA_EXCEEDED:
    'No queda espacio en este navegador para el recibo. No se ha borrado nada: exporta un respaldo o quita adjuntos grandes y vuelve a intentarlo.',
  FILE_STORAGE_UNAVAILABLE:
    'No se pudo guardar el recibo en este navegador. No se ha borrado nada.',
  RATES_INVALID: 'Cada tasa debe ser un número mayor que 0 con hasta 6 decimales.',
  FINANCE_CONFLICT:
    'Estos datos cambiaron en otra pestaña o dispositivo. Se han recargado: revísalos antes de repetir el cambio.',
  BOOKINGS_CHANGED_ELSEWHERE:
    'Estos datos cambiaron en otra pestaña o dispositivo. Se han recargado: revísalos antes de repetir el cambio.',
  FINANCE_NOT_SAVED: 'No se pudieron guardar los cambios en el dispositivo.',
  BOOKINGS_NOT_PERSISTED: 'No se pudieron guardar los cambios en el dispositivo.',
  RECEIPT_NOT_STORED: 'No se pudo guardar el comprobante en este navegador.',
};

export function financeErrorMessage(error: DomainError): string {
  return ERROR_MESSAGES[error.code] ?? error.message;
}

export function formatEurInDisplay(
  eurMoney: Money,
  displayCurrency: Currency,
  table: ExchangeRateTable,
): string {
  const shown =
    displayCurrency === CALCULATION_CURRENCY
      ? eurMoney
      : convertMoney(eurMoney, displayCurrency, table);
  return formatAmount(shown);
}

export function displayDecimalFromEur(
  eurMoney: Money,
  displayCurrency: Currency,
  table: ExchangeRateTable,
): string {
  const converted =
    displayCurrency === CALCULATION_CURRENCY
      ? eurMoney
      : convertMoney(eurMoney, displayCurrency, table);
  const decimals = DISPLAY_DECIMALS[displayCurrency];
  return toDecimal(converted).toFixed(decimals);
}

export function memberInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]!}${parts[1]![0]!}`.toUpperCase();
}

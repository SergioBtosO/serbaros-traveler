import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { newMetadata, type EntityMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { AppliedExchangeRate } from '@/shared/kernel/domain/exchange-rates';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import type { Id } from '@/shared/kernel/domain/id';
import type { LegacyId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { cleanText } from '@/shared/kernel/domain/text';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { applyRate, CALCULATION_CURRENCY } from './exchange';
import { PAYMENT_METHODS, type PaymentMethod, type PaymentType } from './finance-vocabulary';

/** Id de un pago (ADR-019). Solo lo usa finance. */
export type PaymentId = Id<'Payment'>;

export const PAYMENT_NOTES_MAX = 2000;
export const RECEIPT_NAME_MAX = 200;

/**
 * **Payment** (raíz simple, domain-model §4.5, RN-60): un integrante paga a otro para liquidar. Total
 * o parcial es solo una etiqueta (`type`); el importe del total se pre-rellena con el pendiente exacto
 * (D-13, R7). Guarda su moneda y la tasa con que se convierte a EUR (D-48), así que cambiar después
 * las tasas del viaje no lo mueve. Puede ir desde o hacia un integrante de baja (D-16). El recibo es
 * un `FileRef` del almacén de adjuntos (ADR-017, D-27: ≤ 5 MB), nunca un data URL.
 */
export interface Payment {
  readonly id: PaymentId;
  readonly tripId: TripId;
  readonly from: MemberId;
  readonly to: MemberId;
  readonly amount: Money;
  readonly appliedRate: AppliedExchangeRate;
  readonly type: PaymentType;
  readonly date: LocalDate;
  readonly method: PaymentMethod;
  readonly notes: string;
  readonly receipt: FileRef | null;
  /** Nombre del archivo del recibo tal como lo eligió el usuario (el legacy lo muestra). */
  readonly receiptName: string;
  readonly legacyId?: LegacyId;
  readonly meta: EntityMetadata;
  /** Solo en la cuenta: un `editor` borra únicamente los suyos (`D-90`). */
  readonly recordedByMe?: boolean;
}

/** Lo que llega del formulario M05 (sin recibo: el caso de uso lo guarda antes en `FileStorage`). */
export interface PaymentInput {
  readonly from: MemberId;
  readonly to: MemberId;
  readonly amount: Money;
  readonly type: PaymentType;
  readonly date: LocalDate;
  readonly method: string;
  readonly notes: string;
}

export const PAYMENT_ERRORS = {
  sameMember: () =>
    domainError('PAYMENT_SAME_MEMBER', 'Quien paga y quien recibe deben ser distintos'),
  notPositive: () => domainError('PAYMENT_AMOUNT_NOT_POSITIVE', 'El importe debe ser mayor que 0'),
  rateMismatch: () =>
    domainError('PAYMENT_RATE_MISMATCH', 'La tasa aplicada no es la de la moneda del pago'),
  method: () => domainError('PAYMENT_METHOD_INVALID', 'Medio de pago no admitido'),
  notesTooLong: () =>
    domainError('PAYMENT_NOTES_TOO_LONG', `Máximo ${PAYMENT_NOTES_MAX} caracteres`),
} as const;

export const isPaymentMethod = (value: string): value is PaymentMethod =>
  (PAYMENT_METHODS as readonly string[]).includes(value);

export function createPayment(
  id: PaymentId,
  tripId: TripId,
  input: PaymentInput,
  appliedRate: AppliedExchangeRate,
  at: Instant,
  extra: {
    readonly receipt?: FileRef | null;
    readonly receiptName?: string;
    readonly legacyId?: LegacyId;
  } = {},
): Result<Payment, DomainError> {
  if (input.from === input.to) return err(PAYMENT_ERRORS.sameMember());
  if (input.amount.amountMinor <= 0) return err(PAYMENT_ERRORS.notPositive());
  if (appliedRate.from !== input.amount.currency || appliedRate.to !== CALCULATION_CURRENCY) {
    return err(PAYMENT_ERRORS.rateMismatch());
  }
  if (!isPaymentMethod(input.method)) return err(PAYMENT_ERRORS.method());
  const notes = input.notes.trim();
  if (notes.length > PAYMENT_NOTES_MAX) return err(PAYMENT_ERRORS.notesTooLong());
  return ok({
    id,
    tripId,
    from: input.from,
    to: input.to,
    amount: input.amount,
    appliedRate,
    type: input.type,
    date: input.date,
    method: input.method,
    notes,
    receipt: extra.receipt ?? null,
    receiptName: cleanText(extra.receiptName ?? '').slice(0, RECEIPT_NAME_MAX),
    ...(extra.legacyId ? { legacyId: extra.legacyId } : {}),
    meta: newMetadata(at),
  });
}

/** El importe del pago en EUR, con su tasa guardada (D-48). */
export const paymentInEur = (payment: Pick<Payment, 'amount' | 'appliedRate'>): Money =>
  applyRate(payment.amount, payment.appliedRate);

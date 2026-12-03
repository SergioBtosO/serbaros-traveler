import type { ActivityLog } from '@/shared/kernel/application/activity-log';
import type { Clock } from '@/shared/kernel/application/clock';
import type { ExchangeRateProvider } from '@/shared/kernel/application/exchange-rate-provider';
import type { FileStorage } from '@/shared/kernel/application/file-storage';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { memberRef } from '@/shared/kernel/domain/activity';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { FILE_MIME_TYPES, type FileMimeType, type FileRef } from '@/shared/kernel/domain/file-ref';
import type { FileId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { CALCULATION_CURRENCY, rateBetween } from '../domain/exchange';
import { createPayment, type Payment, type PaymentId, type PaymentInput } from '../domain/payment';
import { FINANCE_ERRORS, persistenceError, receiptFileError } from './finance-errors';
import type { FinanceTripReader, PaymentRepository } from './finance-ports';
import type { PaymentsWorkspace } from './payments-workspace';

/** Tope de un recibo (D-27, ADR-017): 5 MB, imagen o PDF, sin recomprimir para que se lea bien. */
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

const SNIFF_BYTES = 12;

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  bytes.length >= offset + signature.length &&
  signature.every((byte, index) => bytes[offset + index] === byte);

/**
 * Detecta el tipo real del comprobante por *magic bytes* (m3 de S06, ADR-017) sin fiarse de
 * `file.type`, que puede llegar vacío o manipulado.
 */
async function sniffReceiptMime(blob: Blob): Promise<FileMimeType | null> {
  const head = blob.slice(0, SNIFF_BYTES);
  const bytes = new Uint8Array(await head.arrayBuffer());
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  // 'RIFF'....'WEBP'
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return 'image/webp';
  }
  // '%PDF'
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return 'application/pdf';
  return null;
}

/** Lo que acepta el selector del comprobante (atributo `accept`). Decide `FileStorage` por *magic bytes*. */
export const RECEIPT_ACCEPT = FILE_MIME_TYPES.join(',');

export interface RegisterPaymentCommand {
  readonly tripId: TripId;
  readonly payment: PaymentInput;
  readonly receipt: { readonly file: Blob; readonly name: string } | null;
}

/**
 * Caso de uso RegisterPayment (M05, RN-60). Necesita ≥ 2 integrantes y que quien paga y quien recibe
 * sean del viaje; pueden estar de baja (D-16) para liquidar su saldo. Guarda la tasa del viaje con que
 * el importe se convierte a EUR (D-48). El recibo va a `FileStorage` en la misma transacción (ADR-017,
 * D-27: ≤ 5 MB, imagen o PDF): si algo falla, no queda nada a medias. Anota en la bitácora (`balance`).
 */
export class RegisterPayment {
  constructor(
    private readonly trips: FinanceTripReader,
    private readonly workspace: PaymentsWorkspace,
    private readonly payments: PaymentRepository,
    private readonly rates: ExchangeRateProvider,
    private readonly files: FileStorage,
    private readonly ids: IdGenerator,
    private readonly tx: TransactionRunner,
    private readonly clock: Clock,
    private readonly activity: ActivityLog,
  ) {}

  async execute(command: RegisterPaymentCommand): Promise<Result<Payment, DomainError>> {
    const trip = await this.trips.read(command.tripId);
    if (!trip) return err(FINANCE_ERRORS.tripNotFound());
    if (trip.members.length < 2) return err(FINANCE_ERRORS.notEnoughMembers());
    const known = new Set(trip.members.map((m) => m.id));
    const { from, to } = command.payment;
    if (!known.has(from) || !known.has(to)) return err(FINANCE_ERRORS.unknownMember());

    let receiptMime: FileMimeType | null = null;
    if (command.receipt) {
      const { file } = command.receipt;
      if (file.size > RECEIPT_MAX_BYTES) return err(FINANCE_ERRORS.receiptTooLarge());
      const detected = await sniffReceiptMime(file).catch(() => null);
      if (!detected) return err(FINANCE_ERRORS.receiptType());
      receiptMime = detected;
    }

    const table = await this.rates.forTrip(command.tripId);
    const rate = rateBetween(table, command.payment.amount.currency, CALCULATION_CURRENCY);
    const id = this.ids.next() as PaymentId;
    // Se valida antes de abrir la transacción, sin recibo; el recibo se añade dentro.
    const draft = createPayment(id, command.tripId, command.payment, rate, this.clock.now());
    if (!draft.ok) return draft;

    let stage: 'file' | 'record' = 'file';
    try {
      const saved = await this.tx.run(async () => {
        await this.workspace.ensureConsumed(command.tripId);
        let receipt: FileRef | null = null;
        if (command.receipt && receiptMime) {
          receipt = await this.files.put({
            fileId: this.ids.next() as FileId,
            tripId: command.tripId,
            mimeType: receiptMime,
            blob: command.receipt.file,
          });
        }
        stage = 'record';
        const payment: Payment = {
          ...draft.value,
          receipt,
          receiptName: receipt ? (command.receipt?.name.trim().slice(0, 200) ?? '') : '',
        };
        await this.payments.save(payment);
        return payment;
      });
      await this.activity
        .record(command.tripId, {
          category: 'balance',
          text: `Pago registrado: ${memberRef(from)} → ${memberRef(to)}`,
        })
        .catch(() => undefined);
      return ok(saved);
    } catch (cause) {
      return err(
        receiptFileError(cause) ??
          (stage === 'file' ? FINANCE_ERRORS.receiptNotStored() : persistenceError(cause)),
      );
    }
  }
}

/**
 * Caso de uso DeletePayment. La presentación pide confirmación siempre (D-21, RN-63) nombrando el pago.
 * Borra también el binario del recibo, en la misma transacción.
 */
export class DeletePayment {
  constructor(
    private readonly workspace: PaymentsWorkspace,
    private readonly payments: PaymentRepository,
    private readonly files: FileStorage,
    private readonly tx: TransactionRunner,
    private readonly activity: ActivityLog,
  ) {}

  async execute(tripId: TripId, id: PaymentId): Promise<Result<Payment, DomainError>> {
    try {
      const removed = await this.tx.run(async () => {
        await this.workspace.ensureConsumed(tripId);
        const payment = await this.payments.get(id);
        if (!payment || payment.tripId !== tripId) return null;
        if (payment.receipt) await this.files.delete(payment.receipt.fileId);
        await this.payments.delete(id);
        return payment;
      });
      if (!removed) return err(FINANCE_ERRORS.paymentNotFound());
      await this.activity
        .record(tripId, {
          category: 'balance',
          text: `Pago eliminado: ${memberRef(removed.from)} → ${memberRef(removed.to)}`,
        })
        .catch(() => undefined);
      return ok(removed);
    } catch (cause) {
      return err(persistenceError(cause));
    }
  }
}

/** Consulta GetPaymentReceipt: el binario del comprobante, para verlo o descargarlo. */
export class GetPaymentReceipt {
  constructor(private readonly files: FileStorage) {}

  execute(fileId: FileId): Promise<Blob | null> {
    return this.files.get(fileId).catch(() => null);
  }
}

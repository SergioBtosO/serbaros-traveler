import type { Clock } from '@/shared/kernel/application/clock';
import type { FileStorage } from '@/shared/kernel/application/file-storage';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import type { FileId, TripId } from '@/shared/kernel/domain/ids';
import type { Payment } from '../domain/payment';
import type { PaymentRepository, PaymentsMigrationLog } from './finance-ports';
import type { LegacyFinancePayloadReader } from './legacy-finance-payload-reader';
import { importLegacyPayments } from './legacy-payments-import';

/**
 * Coordina los pagos guardados y los pendientes en el payload legacy (B1, ADR-005).
 * - Lectura: si todavía no hay `PaymentsMigrationLog`, incluye los pagos legacy al vuelo sin escribir.
 * - Escritura: antes de guardar o borrar un pago, consume el payload legacy de forma idempotente en
 *   `payments`, `FileStorage` (recibos ≤ 5 MB, D-27) y `migrations` (`localStorage#finance-payments-v1`),
 *   sin tocar `legacyPayloads`.
 */
export class PaymentsWorkspace {
  constructor(
    private readonly payments: PaymentRepository,
    private readonly legacy: LegacyFinancePayloadReader,
    private readonly migrations: PaymentsMigrationLog,
    private readonly files: FileStorage,
    private readonly ids: IdGenerator,
    private readonly tx: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async list(tripId: TripId): Promise<readonly Payment[]> {
    const stored = await this.payments.listByTrip(tripId);
    if (await this.migrations.find(tripId)) return stored;
    const payload = await this.legacy.read(tripId).catch(() => null);
    if (!payload || payload.payments.length === 0) return stored;
    const imported = importLegacyPayments(payload, this.clock.now(), this.clock.today());
    const known = new Set(stored.map((p) => p.id));
    return [...imported.entries.map((e) => e.payment).filter((p) => !known.has(p.id)), ...stored];
  }

  /**
   * Consume los pagos legacy si existen y aún no se han consumido. Se invoca dentro de una
   * transacción `tx.run` abierta (o abre una si no la hay).
   */
  async ensureConsumed(tripId: TripId): Promise<void> {
    if (await this.migrations.find(tripId)) return;
    const payload = await this.legacy.read(tripId).catch(() => null);
    if (!payload || payload.payments.length === 0) return;

    const imported = importLegacyPayments(payload, this.clock.now(), this.clock.today());
    await this.tx.run(async () => {
      if (await this.migrations.find(tripId)) return;
      let receipts = 0;
      let receiptsSkipped = 0;
      for (const entry of imported.entries) {
        if (await this.payments.get(entry.payment.id)) continue;
        let payment = entry.payment;
        if (entry.receiptSkipped) receiptsSkipped++;
        if (entry.receipt) {
          try {
            const ref = await this.files.put({
              fileId: this.ids.next() as FileId,
              tripId,
              mimeType: entry.receipt.mimeType,
              blob: entry.receipt.blob,
            });
            payment = { ...payment, receipt: ref };
            receipts++;
          } catch {
            // Si el almacén rechaza el recibo legado (cuota/magic bytes), no se pierde el pago.
            payment = { ...payment, receipt: null, receiptName: '' };
            receiptsSkipped++;
          }
        }
        await this.payments.save(payment);
      }
      await this.migrations.record({
        id: this.ids.next(),
        tripId,
        appliedAt: this.clock.now(),
        checksum: imported.checksum,
        counts: {
          payments: imported.entries.length,
          skipped: imported.skipped,
          receipts,
          receiptsSkipped,
        },
        idMap: imported.idMap,
      });
    });
  }
}

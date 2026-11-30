import type { FileStorage } from '@/shared/kernel/application/file-storage';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { FileId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import { zeroMoney } from '@/shared/kernel/domain/money';
import type { Instant } from '@/shared/kernel/domain/time';
import type { Payment, PaymentId } from '../domain/payment';
import type { PaymentRepository, TripExchangeRatesRepository } from './finance-ports';
import type { CopyTripFund, FundMemberReferences } from './fund-contracts';
import type { GetTripBalanceQuery } from './get-trip-balance.query';
import type { PaymentsWorkspace } from './payments-workspace';
import {
  CopyTripFinance,
  GetFinanceSummariesQuery,
  HasMemberFinanceReferencesQuery,
  type FinanceSummary,
} from './trip-finance.contracts';

/**
 * HasMemberFinanceReferencesQuery real (D-16): comprueba pagos (incluidos los legacy pendientes)
 * o aportes en el fondo común (`FundMemberReferences`).
 */
export class WorkspaceHasMemberFinanceReferencesQuery extends HasMemberFinanceReferencesQuery {
  constructor(
    private readonly payments: PaymentsWorkspace,
    private readonly fundRefs: FundMemberReferences,
  ) {
    super();
  }

  async execute(tripId: TripId, memberId: MemberId): Promise<boolean> {
    const [payments, inFund] = await Promise.all([
      this.payments.list(tripId),
      this.fundRefs.hasContributions(tripId, memberId),
    ]);
    return inFund || payments.some((p) => p.from === memberId || p.to === memberId);
  }
}

/**
 * CopyTripFinance real (DuplicateTrip): copia tasas propias, pagos (consumiendo antes si vienen del
 * payload legacy), sus recibos en `FileStorage`, y el fondo común (`CopyTripFund`), dentro de la
 * transacción de `DuplicateTrip`. Los ids de integrante los conserva `DuplicateTrip`.
 */
export class WorkspaceCopyTripFinance extends CopyTripFinance {
  constructor(
    private readonly payments: PaymentRepository,
    private readonly rates: TripExchangeRatesRepository,
    private readonly files: FileStorage,
    private readonly ids: IdGenerator,
    private readonly copyFund: CopyTripFund,
  ) {
    super();
  }

  async execute(from: TripId, to: TripId, at: Instant): Promise<void> {
    const [sourcePayments, sourceRates] = await Promise.all([
      this.payments.listByTrip(from),
      this.rates.get(from),
    ]);

    if (sourceRates) {
      await this.rates.save({
        tripId: to,
        rates: sourceRates.rates,
        meta: newMetadata(at),
      });
    }

    for (const source of sourcePayments) {
      let receipt: FileRef | null = null;
      let receiptName = source.receiptName;
      if (source.receipt) {
        const blob = await this.files.get(source.receipt.fileId).catch(() => null);
        if (blob) {
          receipt = await this.files.put({
            fileId: this.ids.next() as FileId,
            tripId: to,
            mimeType: source.receipt.mimeType,
            blob,
          });
        } else {
          receiptName = '';
        }
      }
      const copy: Payment = {
        ...source,
        id: this.ids.next() as PaymentId,
        tripId: to,
        receipt,
        receiptName,
        legacyId: undefined,
        meta: newMetadata(at),
      };
      await this.payments.save(copy);
    }

    await this.copyFund.execute(from, to, at);
  }
}

/** GetFinanceSummariesQuery real (dashboard / reporting): gasto real, pendiente de liquidar y pagos. */
export class WorkspaceGetFinanceSummariesQuery extends GetFinanceSummariesQuery {
  constructor(private readonly balanceQuery: GetTripBalanceQuery) {
    super();
  }

  execute(tripIds: readonly TripId[]): Promise<readonly FinanceSummary[]> {
    return Promise.all(
      tripIds.map(async (tripId) => {
        const balance = await this.balanceQuery.execute(tripId);
        if (!balance) {
          return {
            tripId,
            actualSpentEur: zeroMoney('EUR'),
            pendingToSettleEur: zeroMoney('EUR'),
            payments: 0,
          };
        }
        return {
          tripId,
          actualSpentEur: balance.totals.actual,
          pendingToSettleEur: balance.settlement.pending,
          payments: balance.payments.length,
        };
      }),
    );
  }
}

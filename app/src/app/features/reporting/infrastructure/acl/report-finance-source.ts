import { Injectable, inject } from '@angular/core';
import { GetFinanceSummariesQuery, type FinanceSummary } from '@/features/finance/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { ReportFinanceSource } from '../../application/report-ports';
import type { ReportFinanceSection } from '../../application/trip-report-model';

/** Sección de finanzas: `null` si el viaje aún no tiene gasto real ni pagos (no se pinta). */
export function toReportFinance(summary: FinanceSummary | undefined): ReportFinanceSection | null {
  if (!summary) return null;
  if (summary.actualSpentEur.amountMinor === 0 && summary.payments === 0) return null;
  return {
    actualSpent: summary.actualSpentEur,
    pendingToSettle: summary.pendingToSettleEur,
    payments: summary.payments,
  };
}

/**
 * Adaptador ACL de `ReportFinanceSource` sobre `GetFinanceSummariesQuery` de finance (DR-07), la
 * consulta real de Balance (TV1-035): gasto real y pendiente de liquidar en EUR con las tasas del
 * viaje (D-48) y número de pagos. Sustituye al adaptador provisional del inicio de TV1-037. Amplía el
 * contenido legacy del informe (D-49 lo dejaba fuera): lo pidió el coordinador tras fusionar saldos.
 */
@Injectable()
export class FinanceReportFinanceSource extends ReportFinanceSource {
  private readonly summaries = inject(GetFinanceSummariesQuery);

  async read(tripId: TripId): Promise<ReportFinanceSection | null> {
    const [summary] = await this.summaries.execute([tripId]);
    return toReportFinance(summary);
  }
}

import { Injectable } from '@angular/core';
import { ReportFinanceSource } from '../../application/report-ports';
import type { ReportFinanceSection } from '../../application/trip-report-model';

/**
 * Adaptador **provisional** de `ReportFinanceSource` (TV1-037): responde `null` y el informe sale sin
 * sección de finanzas, como pide D-49 y como el legacy. Hoy `GetFinanceSummariesQuery` es un stub que
 * daría «0,00 €» con apariencia de dato real. Cuando se fusione finance-saldos, el coordinador avise y
 * el PO confirme que el informe lleva gasto real (cambio sobre D-49), se sustituye por un ACL sobre
 * `GetFinanceSummariesQuery` sin tocar el puerto ni los renderizadores.
 */
@Injectable()
export class PendingReportFinanceSource extends ReportFinanceSource {
  read(): Promise<ReportFinanceSection | null> {
    return Promise.resolve(null);
  }
}

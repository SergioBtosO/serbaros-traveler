import { TestBed } from '@angular/core/testing';
import { GetFinanceSummariesQuery, type FinanceSummary } from '@/features/finance/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { FinanceReportFinanceSource, toReportFinance } from './report-finance-source';

const TRIP = 'trip-1' as TripId;
const eur = (amountMinor: number) => ({ amountMinor, currency: 'EUR' as const });

class Summaries extends GetFinanceSummariesQuery {
  readonly calls: (readonly TripId[])[] = [];
  constructor(private readonly value: FinanceSummary[]) {
    super();
  }
  execute(tripIds: readonly TripId[]): Promise<readonly FinanceSummary[]> {
    this.calls.push(tripIds);
    return Promise.resolve(this.value);
  }
}

describe('FinanceReportFinanceSource (TV1-037 sobre TV1-035)', () => {
  it('traduce el resumen de Balance a la sección del informe', async () => {
    const summaries = new Summaries([
      { tripId: TRIP, actualSpentEur: eur(52050), pendingToSettleEur: eur(12000), payments: 3 },
    ]);
    TestBed.configureTestingModule({
      providers: [
        FinanceReportFinanceSource,
        { provide: GetFinanceSummariesQuery, useValue: summaries },
      ],
    });
    expect(await TestBed.inject(FinanceReportFinanceSource).read(TRIP)).toEqual({
      actualSpent: eur(52050),
      pendingToSettle: eur(12000),
      payments: 3,
    });
    expect(summaries.calls).toEqual([[TRIP]]);
  });

  it('sin gasto real ni pagos no hay sección', () => {
    expect(
      toReportFinance({
        tripId: TRIP,
        actualSpentEur: eur(0),
        pendingToSettleEur: eur(0),
        payments: 0,
      }),
    ).toBeNull();
    expect(toReportFinance(undefined)).toBeNull();
  });
});

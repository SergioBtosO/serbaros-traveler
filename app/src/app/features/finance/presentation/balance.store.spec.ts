import { TestBed } from '@angular/core/testing';
import { savedWithoutReceipt } from '@/shared/kernel/application/receipt-validation';
import type { TripId } from '@/shared/kernel/domain/ids';
import { err } from '@/shared/kernel/domain/result';
import {
  RouteApprovalCommands,
  RouteApprovalReader,
} from '@/shared/kernel/application/approval-gate';
import { BalanceRouteSummaryReader } from '../application/balance-route-summary-reader';
import {
  ResetTripExchangeRates,
  SetTripExchangeRates,
} from '../application/exchange-rate.use-cases';
import { ExpenseRecorder, type QuickExpenseInput } from '../application/expense-recorder';
import { GetTripBalanceQuery } from '../application/get-trip-balance.query';
import {
  DeletePayment,
  GetPaymentReceipt,
  RegisterPayment,
} from '../application/payment.use-cases';
import { BalanceStore } from './balance.store';

/** Si se perdiera el aviso, la persona creería que el recibo está guardado; si no se cerrara, lo repetiría. */
describe('BalanceStore: guardado sin recibo (TV2-027)', () => {
  it('cierra el formulario, recarga y deja el aviso a la vista', async () => {
    let reads = 0;
    const read = async () => {
      reads++;
      return { members: [], expenses: [] };
    };
    const failing = async () => err(savedWithoutReceipt());
    TestBed.configureTestingModule({
      providers: [
        BalanceStore,
        { provide: GetTripBalanceQuery, useValue: { execute: read } },
        { provide: ExpenseRecorder, useValue: { record: failing } },
        { provide: RouteApprovalReader, useValue: { isApproved: async () => true } },
        { provide: BalanceRouteSummaryReader, useValue: { routeSummary: async () => null } },
        { provide: RouteApprovalCommands, useValue: {} },
        { provide: ResetTripExchangeRates, useValue: {} },
        { provide: SetTripExchangeRates, useValue: {} },
        { provide: DeletePayment, useValue: {} },
        { provide: GetPaymentReceipt, useValue: {} },
        { provide: RegisterPayment, useValue: {} },
      ],
    });
    const store = TestBed.inject(BalanceStore);
    await store.open('t1' as TripId);
    expect([store.state(), reads]).toEqual(['ready', 1]);

    expect(await store.registerQuickExpense({} as Omit<QuickExpenseInput, 'tripId'>)).toBeNull();
    expect(reads).toBe(2);
    expect(store.error()).toBe(savedWithoutReceipt().message);
    expect(store.announcement()).toBe('');
  });
});

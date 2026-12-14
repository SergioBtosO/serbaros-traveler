import { Injectable, inject } from '@angular/core';
import { ListTripExpensesQuery } from '@/features/bookings/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { ExpenseSource } from '../../application/expense-source';
import type { TripExpenseSet } from '../../domain/expense';

/**
 * Adaptador ACL de ExpenseSource sobre la public-api de bookings (C3): cada partida es un `Expense`.
 * Solo traduce; las reglas (real o previsto, D-14; participantes, D-16/D-18; personas, D-01) son las
 * de bookings, para que Reservas y Balance den las mismas cifras.
 */
@Injectable()
export class BookingsExpenseSource extends ExpenseSource {
  private readonly expenses = inject(ListTripExpensesQuery);

  async list(tripId: TripId): Promise<TripExpenseSet> {
    const result = await this.expenses.execute(tripId);
    return {
      headcount: result.headcount,
      expenses: result.expenses.map((e) => ({
        itemId: e.id,
        title: e.title,
        category: e.category,
        ...(e.direction === 'income' ? { direction: 'income' as const } : {}),
        amount: e.amount,
        appliedRate: e.appliedRate,
        payer: e.payer,
        participants: e.participants,
        ...(e.split && e.split.kind !== 'equal' ? { split: e.split } : {}),
        kind: e.kind,
        ...(e.receipt !== undefined ? { receipt: e.receipt } : {}),
        ...(e.receiptName ? { receiptName: e.receiptName } : {}),
        legacyId: e.legacyId,
      })),
    };
  }
}

import { Injectable, inject } from '@angular/core';
import { CreateBookingExpense } from '@/features/bookings/public-api';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { BookingItemId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { ExpenseRecorder, type QuickExpenseInput } from '../../application/expense-recorder';

/** Adaptador ACL de `ExpenseRecorder` sobre `CreateBookingExpense` (`bookings/public-api`). */
@Injectable()
export class BookingsExpenseRecorder extends ExpenseRecorder {
  private readonly createExpense = inject(CreateBookingExpense);

  async record(input: QuickExpenseInput): Promise<Result<BookingItemId, DomainError>> {
    const result = await this.createExpense.execute(input);
    return result.ok ? ok(result.value.id) : err(result.error);
  }
}

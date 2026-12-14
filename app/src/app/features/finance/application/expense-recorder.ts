import type { ReceiptAttachment } from '@/shared/kernel/application/receipt-validation';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { ExpenseSplit } from '@/shared/kernel/domain/expense-split';
import type { BookingItemId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { Result } from '@/shared/kernel/domain/result';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type { ExpenseCategory, ExpenseDirection } from '../domain/finance-vocabulary';

export type QuickExpensePayer =
  { readonly kind: 'member'; readonly memberId: MemberId } | { readonly kind: 'fund' };

export interface QuickExpenseInput {
  readonly tripId: TripId;
  readonly category: ExpenseCategory;
  readonly direction?: ExpenseDirection;
  readonly title: string;
  readonly amount: Money;
  readonly payer: QuickExpensePayer;
  readonly participantIds: readonly MemberId[];
  readonly split?: ExpenseSplit;
  readonly date: LocalDate | null;
  readonly notes: string;
  readonly receipt: ReceiptAttachment | null;
}

/**
 * Puerto de salida para crear un gasto real rápido desde Balance. En V1 la raíz dueña es
 * `BookingItem` (C3), así que el adaptador ACL traduce al comando público de `bookings`.
 */
export abstract class ExpenseRecorder {
  abstract record(input: QuickExpenseInput): Promise<Result<BookingItemId, DomainError>>;
}

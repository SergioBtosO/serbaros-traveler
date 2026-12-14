import type { ReceiptAttachment } from '@/shared/kernel/application/receipt-validation';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { ExpenseSplit } from '@/shared/kernel/domain/expense-split';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import type { LocalDate } from '@/shared/kernel/domain/time';
import { MANUAL_DEFAULT_STATUS, type BookingItem } from '../domain/booking-item';
import type { BookingCategory, BookingDirection } from '../domain/booking-vocabulary';
import { BOOKING_ERRORS } from './booking-errors';
import type { SaveBookingItem } from './booking.use-cases';

export type QuickExpensePayer =
  { readonly kind: 'member'; readonly memberId: MemberId } | { readonly kind: 'fund' };

export interface CreateBookingExpenseCommand {
  readonly tripId: TripId;
  readonly category: BookingCategory;
  readonly direction?: BookingDirection;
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
 * Alta rápida de gasto real desde Balance (C3: la raíz sigue siendo `BookingItem`). Funciona tanto
 * con la puerta de Reservas aprobada como en borrador siempre que el viaje tenga integrantes activos.
 * Fija los participantes en `manual` desde el alta (C2).
 */
export class CreateBookingExpense {
  constructor(private readonly saveItem: SaveBookingItem) {}

  async execute(command: CreateBookingExpenseCommand): Promise<Result<BookingItem, DomainError>> {
    if (command.amount.amountMinor <= 0) return err(BOOKING_ERRORS.amountNotPositive());
    if (command.participantIds.length === 0) return err(BOOKING_ERRORS.participantsRequired());
    const result = await this.saveItem.execute({
      tripId: command.tripId,
      itemId: null,
      item: {
        category: command.category,
        ...(command.direction === 'income' ? { direction: 'income' as const } : {}),
        status: MANUAL_DEFAULT_STATUS,
        title: command.title,
        cost: command.amount,
        payer: command.payer,
        participants: { mode: 'manual', ids: [...command.participantIds] },
        ...(command.split ? { split: command.split } : {}),
        startDate: command.date,
        endDate: null,
        location: '',
        code: '',
        url: '',
        notes: command.notes,
      },
      receipt: command.receipt,
    });
    return result.ok ? ok(result.value) : result;
  }
}

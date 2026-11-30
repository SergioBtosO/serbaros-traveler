import type { TripId } from '@/shared/kernel/domain/ids';
import type { TripExpenseSet } from '../domain/expense';

/**
 * Puerto de salida ExpenseSource (C3): los gastos del viaje como `Expense`. No hay `ExpenseRepository`:
 * el gasto es la partida de bookings. Adaptador: `BookingsExpenseSource`, ACL sobre
 * `ListTripExpensesQuery` de la public-api de bookings (D-14, D-18).
 */
export abstract class ExpenseSource {
  abstract list(tripId: TripId): Promise<TripExpenseSet>;
}

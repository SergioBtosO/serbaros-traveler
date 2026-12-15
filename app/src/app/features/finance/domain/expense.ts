import type { AppliedExchangeRate } from '@/shared/kernel/domain/exchange-rates';
import type { ExpenseSplit } from '@/shared/kernel/domain/expense-split';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import type { BookingItemId, MemberId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { ExpenseCategory, ExpenseDirection } from './finance-vocabulary';

/** Quién pagó un gasto: un integrante (también de baja, D-16), el fondo común o nadie todavía. */
export type ExpensePayer =
  | { readonly kind: 'member'; readonly memberId: MemberId }
  | { readonly kind: 'fund' }
  | { readonly kind: 'none' };

/**
 * **Expense** (VO, domain-model §4.5): la vista financiera de una partida (`BookingItem`, C3). No se
 * guarda: la produce `ExpenseSource` (ACL sobre bookings). `kind` sigue D-03/D-14: solo el gasto real
 * (`actual`) entra en saldos y liquidación; el previsto (`planned`) se muestra aparte (RN-55).
 * `amount` va en la moneda de la partida; la conversión a la moneda de cálculo la hace finance con la
 * tabla del viaje (D-48) y guarda la tasa aplicada.
 */
export interface Expense {
  readonly itemId: BookingItemId;
  readonly title: string;
  readonly category: ExpenseCategory;
  /** Por defecto `'expense'`; `'income'` representa un ingreso o devolución. */
  readonly direction?: ExpenseDirection;
  readonly amount: Money;
  /** **D-48**: tasa a EUR guardada con la partida; `null` si es anterior a S06 (`legacy-2026-11`). */
  readonly appliedRate: AppliedExchangeRate | null;
  readonly payer: ExpensePayer;
  /** Ya resueltos por bookings (`ParticipantResolver`, D-16/D-18). */
  readonly participants: readonly MemberId[];
  /** Reparto desigual opcional (`shares` o `exact`). Si falta o es `equal`, reparte por igual. */
  readonly split?: ExpenseSplit;
  readonly kind: 'actual' | 'planned';
  readonly receipt?: FileRef | null;
  readonly receiptName?: string;
  readonly legacyId: string | null;
}

/** Gastos de un viaje y sus personas efectivas (D-01). */
export interface TripExpenseSet {
  readonly headcount: number;
  readonly expenses: readonly Expense[];
}

import type { AppliedExchangeRate } from '@/shared/kernel/domain/exchange-rates';
import type { ExpenseSplit } from '@/shared/kernel/domain/expense-split';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import type { BookingItemId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { BookingPayer } from '../domain/booking-item';
import { resolveParticipants, type TripPeople } from '../domain/booking-people';
import { isActualExpense } from '../domain/booking-progress';
import type {
  BookingCategory,
  BookingDirection,
  BookingStatus,
} from '../domain/booking-vocabulary';
import type { BookingRouteReader, BookingTripReader } from './booking-ports';
import type { BookingsWorkspace } from './bookings-workspace';
import { headcount } from './bookings.queries';

/** Quién pagó una partida, visto desde finance: un integrante, el fondo común o nadie todavía. */
export type TripExpensePayer = BookingPayer;

/**
 * Una partida vista como gasto (C3): finance la consume como `Expense` por su ACL. Sin datos sensibles
 * (ni `code` ni `url` ni notas). `participants` ya está resuelto con `ParticipantResolver` (D-16, D-18)
 * y `kind` sigue D-03/D-14 (`isActualExpense`), así Reservas y Balance dan las mismas cifras (RN-36,
 * RN-54, PER-01).
 */
export interface TripExpense {
  readonly id: BookingItemId;
  readonly category: BookingCategory;
  readonly direction?: BookingDirection;
  readonly title: string;
  readonly status: BookingStatus;
  /** Coste en la moneda en que se guardó la partida (D-48: la conversión la hace finance). */
  readonly amount: Money;
  /** **D-48**: tasa a EUR guardada con la partida; `null` si es anterior a S06 (`legacy-2026-11`). */
  readonly appliedRate: AppliedExchangeRate | null;
  readonly payer: TripExpensePayer;
  readonly participants: readonly MemberId[];
  readonly split?: ExpenseSplit;
  /** **D-03/D-14**: `actual` si está reservada o pagada **con pagador**; si no, `planned`. */
  readonly kind: 'actual' | 'planned';
  /** Comprobante opcional adjunto (ADR-017). */
  readonly receipt?: FileRef | null;
  readonly receiptName?: string;
  /** Id legacy (`bki_…`) si viene del payload legacy; si no, `null`. */
  readonly legacyId: string | null;
}

/** Gastos de un viaje y sus personas efectivas (D-01: confirmados → registrados → mínimo). */
export interface TripExpenses {
  readonly tripId: TripId;
  readonly headcount: number;
  readonly expenses: readonly TripExpense[];
}

/**
 * Consulta ListTripExpensesQuery (arranque de S06): las partidas del viaje como gastos, para el ACL
 * `BookingItem → Expense` de finance. No hay `ExpenseRepository` (C3). Incluye las partidas del payload
 * legacy aún sin consumir, con el mismo id que tendrán al consumirlo.
 */
export abstract class ListTripExpensesQuery {
  abstract execute(tripId: TripId): Promise<TripExpenses>;
}

const NO_PEOPLE: TripPeople = { members: [], membersMin: 1, presence: new Map() };

/**
 * ListTripExpensesQuery real. Reutiliza `isActualExpense` (D-14), `resolveParticipants` (D-16, D-18)
 * y `headcount` (D-01); no añade reglas.
 */
export class WorkspaceListTripExpensesQuery extends ListTripExpensesQuery {
  constructor(
    private readonly workspace: BookingsWorkspace,
    private readonly routes: BookingRouteReader,
    private readonly trips: BookingTripReader,
  ) {
    super();
  }

  async execute(tripId: TripId): Promise<TripExpenses> {
    const [{ items }, plan] = await Promise.all([
      this.workspace.read(tripId),
      this.routes.read(tripId),
    ]);
    const trip = await this.trips.read(tripId, plan?.stops ?? []);
    const people = trip ?? NO_PEOPLE;
    return {
      tripId,
      headcount: trip ? headcount(trip) : 1,
      expenses: items.map((item) => ({
        id: item.id,
        category: item.category,
        ...(item.direction === 'income' ? { direction: 'income' as const } : {}),
        title: item.title,
        status: item.status,
        amount: item.cost,
        appliedRate: item.appliedRate ?? null,
        payer: item.payer,
        participants: resolveParticipants(item, people),
        ...(item.split && item.split.kind !== 'equal' ? { split: item.split } : {}),
        kind: isActualExpense(item) ? 'actual' : 'planned',
        ...(item.receipt !== undefined ? { receipt: item.receipt } : {}),
        ...(item.receiptName ? { receiptName: item.receiptName } : {}),
        legacyId: item.legacyId ?? null,
      })),
    };
  }
}

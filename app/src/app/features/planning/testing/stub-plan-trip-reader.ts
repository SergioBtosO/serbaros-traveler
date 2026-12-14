import type { Currency } from '@/shared/kernel/domain/currency';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import {
  PlanTripReader,
  type TripActivityLine,
  type TripBudgetContext,
  type TripOverview,
} from '../application/plan-trip-reader';

/**
 * Doble de PlanTripReader: la moneda base y el contexto del presupuesto de los viajes que conoce;
 * `null` para el resto.
 */
export class StubPlanTripReader extends PlanTripReader {
  constructor(
    private readonly currencies: ReadonlyMap<string, Currency> = new Map(),
    private readonly contexts: Map<string, TripBudgetContext> = new Map(),
    private readonly overviews: ReadonlyMap<string, TripOverview> = new Map(),
  ) {
    super();
  }

  async baseCurrency(tripId: TripId): Promise<Currency | null> {
    return this.currencies.get(tripId) ?? null;
  }

  async budgetContext(tripId: TripId): Promise<TripBudgetContext | null> {
    return this.contexts.get(tripId) ?? null;
  }

  async overview(tripId: TripId): Promise<TripOverview | null> {
    return this.overviews.get(tripId) ?? null;
  }

  /** Bitácora en memoria de cada viaje; `clearActivity` la vacía. */
  readonly lines = new Map<string, TripActivityLine[]>();

  async activity(tripId: TripId): Promise<readonly TripActivityLine[]> {
    return this.lines.get(tripId) ?? [];
  }

  async clearActivity(tripId: TripId): Promise<void> {
    this.lines.delete(tripId);
  }

  /** Cambia la meta del contexto conocido, como haría Trip Management. */
  async setBudgetGoalAmount(
    tripId: TripId,
    amount: Money | null,
  ): Promise<Result<null, DomainError>> {
    const context = this.contexts.get(tripId);
    if (!context) return err(domainError('TRIP_NOT_FOUND', 'El viaje no existe'));
    this.contexts.set(tripId, {
      ...context,
      goal:
        amount && amount.amountMinor > 0
          ? { scope: context.goal?.scope ?? 'person', amount }
          : null,
    });
    return ok(null);
  }
}

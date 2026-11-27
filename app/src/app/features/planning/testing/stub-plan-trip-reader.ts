import type { Currency } from '@/shared/kernel/domain/currency';
import type { TripId } from '@/shared/kernel/domain/ids';
import { PlanTripReader, type TripBudgetContext } from '../application/plan-trip-reader';

/**
 * Doble de PlanTripReader: la moneda base y el contexto del presupuesto de los viajes que conoce;
 * `null` para el resto.
 */
export class StubPlanTripReader extends PlanTripReader {
  constructor(
    private readonly currencies: ReadonlyMap<string, Currency> = new Map(),
    private readonly contexts: ReadonlyMap<string, TripBudgetContext> = new Map(),
  ) {
    super();
  }

  async baseCurrency(tripId: TripId): Promise<Currency | null> {
    return this.currencies.get(tripId) ?? null;
  }

  async budgetContext(tripId: TripId): Promise<TripBudgetContext | null> {
    return this.contexts.get(tripId) ?? null;
  }
}

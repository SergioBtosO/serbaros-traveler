import type { Currency } from '@/shared/kernel/domain/currency';
import type { TripId } from '@/shared/kernel/domain/ids';
import { PlanTripReader } from '../application/plan-trip-reader';

/** Doble de PlanTripReader: la moneda base de los viajes que conoce; `null` para el resto. */
export class StubPlanTripReader extends PlanTripReader {
  constructor(private readonly currencies: ReadonlyMap<string, Currency> = new Map()) {
    super();
  }

  async baseCurrency(tripId: TripId): Promise<Currency | null> {
    return this.currencies.get(tripId) ?? null;
  }
}

import type { Currency } from '@/shared/kernel/domain/currency';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { BudgetGoalTarget, BudgetHeadcount } from '../domain/budget-goal';

/** Lo que el presupuesto necesita del viaje: personas efectivas (D-01) y meta (RN-06). */
export interface TripBudgetContext {
  readonly headcount: BudgetHeadcount;
  readonly goal: BudgetGoalTarget | null;
}

/**
 * Puerto de salida: lo que planning necesita del viaje (Trip Management) para crear su plan y para
 * su presupuesto. Lo implementa un ACL sobre `trips/public-api.ts` (DR-07). Devuelve `null` si el
 * viaje no existe.
 */
export abstract class PlanTripReader {
  abstract baseCurrency(tripId: TripId): Promise<Currency | null>;
  abstract budgetContext(tripId: TripId): Promise<TripBudgetContext | null>;
}

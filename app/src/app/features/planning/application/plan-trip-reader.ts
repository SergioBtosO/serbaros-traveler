import type { Currency } from '@/shared/kernel/domain/currency';
import type { DateRange } from '@/shared/kernel/domain/date-range';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { BudgetGoalTarget, BudgetHeadcount } from '../domain/budget-goal';

/** Lo que el presupuesto necesita del viaje: personas efectivas (D-01) y meta (RN-06). */
export interface TripBudgetContext {
  readonly headcount: BudgetHeadcount;
  readonly goal: BudgetGoalTarget | null;
}

/** Datos del viaje para el Resumen del Planificador (P08): definición y recuento de integrantes. */
export interface TripOverview {
  readonly dates: DateRange;
  readonly membersMin: number;
  readonly membersMax: number;
  readonly baseCurrency: Currency;
  readonly goal: BudgetGoalTarget | null;
  /** Confirmados y registrados (sin las bajas, D-16). */
  readonly confirmed: number;
  readonly registered: number;
}

/**
 * Puerto de salida: lo que planning necesita del viaje (Trip Management) para crear su plan y para
 * su presupuesto. Lo implementa un ACL sobre `trips/public-api.ts` (DR-07). Devuelve `null` si el
 * viaje no existe.
 */
export abstract class PlanTripReader {
  abstract baseCurrency(tripId: TripId): Promise<Currency | null>;
  abstract budgetContext(tripId: TripId): Promise<TripBudgetContext | null>;
  abstract overview(tripId: TripId): Promise<TripOverview | null>;
}

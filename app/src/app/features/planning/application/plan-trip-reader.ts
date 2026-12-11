import type { ActivityCategory } from '@/shared/kernel/domain/activity';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { DateRange } from '@/shared/kernel/domain/date-range';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { Result } from '@/shared/kernel/domain/result';
import type { Instant } from '@/shared/kernel/domain/time';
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

/** Entrada de la bitácora del viaje para el Resumen (RN-10), ya con los nombres resueltos. */
export interface TripActivityLine {
  readonly id: string;
  readonly at: Instant;
  readonly category: ActivityCategory;
  readonly text: string;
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
  /** Bitácora del viaje (RN-10), de lo más reciente a lo más antiguo. */
  abstract activity(tripId: TripId): Promise<readonly TripActivityLine[]>;
  /** «Borrar historial» (D-21: la UI lo confirma antes). */
  abstract clearActivity(tripId: TripId): Promise<void>;
  /**
   * «Editar meta» del Presupuesto (RN-06): fija el importe de la meta conservando su alcance (por
   * persona si no había meta); `null` o 0 la quitan.
   */
  abstract setBudgetGoalAmount(
    tripId: TripId,
    amount: Money | null,
  ): Promise<Result<null, DomainError>>;
}

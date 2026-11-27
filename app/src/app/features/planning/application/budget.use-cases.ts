import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { ok, type Result } from '@/shared/kernel/domain/result';
import { estimateBudget, type BudgetEstimate } from '../domain/budget-estimate';
import type { BudgetTier } from '../domain/plan-settings';
import type { CustomRates } from '../domain/stop';
import {
  editingRoute,
  resetCustomRates,
  setBudgetSettings,
  setStopCustomRates,
  type TripPlan,
} from '../domain/trip-plan';
import type { PlanChange, PlanEditor } from './plan-editor';
import type { TravelRateCatalog } from './travel-rate-catalog';

/**
 * Presupuesto estimado de la **ruta en edición** del Planificador (TV1-030, P13, legacy
 * `calculateFullBudgetSummary`): por persona, en la moneda del presupuesto del plan.
 */
export interface PlanBudget {
  readonly tier: BudgetTier;
  readonly ratesVersion: string;
  readonly estimate: BudgetEstimate;
}

/** Calcula el presupuesto de un plan con el catálogo de tarifas. */
export function budgetOf(plan: TripPlan, catalog: TravelRateCatalog): PlanBudget {
  const tier = plan.budget.tier;
  const estimate = estimateBudget(editingRoute(plan).stops, plan.budget.displayCurrency, {
    stop: (stop) => catalog.stopRates(stop.place, tier),
    leg: (from, to) => catalog.legRates(from.place, to.place, to.transportFromPrev, tier),
  });
  return { tier, ratesVersion: catalog.version, estimate };
}

const withoutValue = (
  plan: Result<TripPlan, DomainError>,
): Result<PlanChange<null>, DomainError> =>
  plan.ok ? ok({ plan: plan.value, value: null }) : plan;

/** Comando SetBudgetSettings (RN-33, RN-04): estilo (Mochilero, Estándar, Confort) y moneda. */
export class SetBudgetSettings {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly tier: BudgetTier;
    readonly displayCurrency: Currency;
  }): Promise<Result<PlanChange<null>, DomainError>> {
    return this.editor.edit(input.tripId, (plan) =>
      withoutValue(
        setBudgetSettings(plan, { tier: input.tier, displayCurrency: input.displayCurrency }),
      ),
    );
  }
}

/**
 * Comando SetCustomRate (RN-33, D-13, legacy «Editable: Hotel · Comida · Transporte»): fija o quita
 * (`null`) una tarifa personalizada de la parada, en la moneda en que se escribe.
 */
export class SetCustomRate {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly stopId: StopId;
    readonly kind: keyof CustomRates;
    readonly rate: Money | null;
  }): Promise<Result<PlanChange<null>, DomainError>> {
    return this.editor.edit(input.tripId, (plan) => {
      const route = editingRoute(plan);
      const stop = route.stops.find((s) => s.id === input.stopId);
      const current: CustomRates = stop?.customRates ?? {};
      const next: Record<string, Money | undefined> = {
        ...current,
        [input.kind]: input.rate ?? undefined,
      };
      return withoutValue(setStopCustomRates(plan, route.id, input.stopId, next as CustomRates));
    });
  }
}

/** Comando ResetCustomRates (legacy «Restablecer»): vuelve a las tarifas de las tablas en la ruta. */
export class ResetCustomRates {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: { readonly tripId: TripId }): Promise<Result<PlanChange<null>, DomainError>> {
    return this.editor.edit(input.tripId, (plan) =>
      withoutValue(resetCustomRates(plan, editingRoute(plan).id)),
    );
  }
}

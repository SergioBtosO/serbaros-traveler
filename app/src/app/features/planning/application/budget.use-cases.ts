import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { zeroMoney } from '@/shared/kernel/domain/money';
import { ok, type Result } from '@/shared/kernel/domain/result';
import {
  goalProgress,
  groupTotal,
  type BudgetHeadcount,
  type GoalProgress,
} from '../domain/budget-goal';
import { estimateBudget, type BudgetEstimate, type RateLookup } from '../domain/budget-estimate';
import type { BudgetTier } from '../domain/plan-settings';
import { isFreeStay, type CustomRates } from '../domain/stop';
import {
  editingRoute,
  resetCustomRates,
  setBudgetSettings,
  setStopCustomRates,
  type TripPlan,
} from '../domain/trip-plan';
import { ACTIVITY } from './activity-notes';
import type { PlanChange, PlanEditor } from './plan-editor';
import type { PlanTripReader, TripBudgetContext } from './plan-trip-reader';
import type { TravelRateCatalog } from './travel-rate-catalog';

/**
 * Presupuesto estimado de la **ruta en edición** del Planificador (TV1-030, P13, legacy
 * `calculateFullBudgetSummary`): por persona, en la moneda del presupuesto del plan, y con el viaje,
 * el total del grupo y la meta.
 */
export interface PlanBudget {
  readonly tier: BudgetTier;
  readonly ratesVersion: string;
  readonly estimate: BudgetEstimate;
  /** Total del grupo con las personas efectivas (D-01, PER-01); `null` sin datos del viaje. */
  readonly group: { readonly headcount: BudgetHeadcount; readonly total: Money } | null;
  /** Avance frente a la meta del viaje (RN-06, PRE-03); `null` si no hay meta. */
  readonly goal: GoalProgress | null;
}

/** Tarifas del catálogo para un estilo, como las pide `estimateBudget`. */
export function rateLookup(catalog: TravelRateCatalog, tier: BudgetTier): RateLookup {
  return {
    stop: (stop) => catalog.stopRates(stop.place, tier),
    leg: (from, to) => catalog.legRates(from.place, to.place, to.transportFromPrev, tier),
  };
}

/** Calcula el presupuesto de un plan con el catálogo de tarifas y, si llega, el contexto del viaje. */
export function budgetOf(
  plan: TripPlan,
  catalog: TravelRateCatalog,
  context: TripBudgetContext | null = null,
): PlanBudget {
  const tier = plan.budget.tier;
  const estimate = estimateBudget(
    editingRoute(plan).stops,
    plan.budget.displayCurrency,
    rateLookup(catalog, tier),
  );
  const headcount = context?.headcount ?? null;
  return {
    tier,
    ratesVersion: catalog.version,
    estimate,
    group: headcount ? { headcount, total: groupTotal(estimate.perPerson, headcount.count) } : null,
    goal:
      context?.goal && headcount
        ? goalProgress(context.goal, estimate.perPerson, headcount.count)
        : null,
  };
}

/** Consulta GetBudgetContextQuery: personas efectivas y meta del viaje, para el presupuesto. */
export class GetBudgetContextQuery {
  constructor(private readonly trips: PlanTripReader) {}

  execute(tripId: TripId): Promise<TripBudgetContext | null> {
    return this.trips.budgetContext(tripId);
  }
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
    return this.editor.edit(
      input.tripId,
      (plan) => {
        const route = editingRoute(plan);
        const stop = route.stops.find((s) => s.id === input.stopId);
        const current: CustomRates = stop?.customRates ?? {};
        const next: Record<string, Money | undefined> = {
          ...current,
          [input.kind]: input.rate ?? undefined,
        };
        return withoutValue(setStopCustomRates(plan, route.id, input.stopId, next as CustomRates));
      },
      (_, change) => ACTIVITY.customRate(change.plan, input.stopId, input.kind, input.rate),
    );
  }
}

/** Comando ResetCustomRates (legacy «Restablecer»): vuelve a las tarifas de las tablas en la ruta. */
export class ResetCustomRates {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: { readonly tripId: TripId }): Promise<Result<PlanChange<null>, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (plan) => withoutValue(resetCustomRates(plan, editingRoute(plan).id)),
      () => ACTIVITY.ratesReset(),
    );
  }
}

/**
 * Comando SetFreeStays («🏠 Casa 0 €»): marca o desmarca el hospedaje gratuito de varias paradas de la
 * ruta en edición en un solo guardado. Marcar fija la tarifa de hospedaje en 0 (en la moneda del
 * presupuesto); desmarcar la quita y vuelve a la orientativa. Las demás tarifas no cambian. Las
 * paradas que ya están en el estado pedido se dejan como están.
 */
export class SetFreeStays {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly stopIds: readonly StopId[];
    readonly free: boolean;
  }): Promise<Result<PlanChange<null>, DomainError>> {
    let changed: StopId[] = [];
    return this.editor.edit(
      input.tripId,
      (plan) => {
        const route = editingRoute(plan);
        changed = route.stops
          .filter((s) => input.stopIds.includes(s.id) && isFreeStay(s) !== input.free)
          .map((s) => s.id);
        let next: Result<TripPlan, DomainError> = ok(plan);
        for (const stopId of changed) {
          if (!next.ok) break;
          const stop = route.stops.find((s) => s.id === stopId)!;
          const rates: CustomRates = { ...stop.customRates, lodging: undefined };
          next = setStopCustomRates(
            next.value,
            route.id,
            stopId,
            input.free ? { ...rates, lodging: zeroMoney(plan.budget.displayCurrency) } : rates,
          );
        }
        return withoutValue(next);
      },
      (_, change) => (changed.length ? ACTIVITY.freeStays(change.plan, changed, input.free) : null),
    );
  }
}

/**
 * Comando SetBudgetGoal («Editar meta» del Presupuesto, RN-06): cambia el importe de la meta del viaje
 * en la moneda en que se escribe, conservando su alcance (por persona o de grupo); sin meta previa,
 * crea una por persona. `null` o 0 quitan la meta. Lo guarda Trip Management por el puerto.
 */
export class SetBudgetGoal {
  constructor(private readonly trips: PlanTripReader) {}

  execute(input: {
    readonly tripId: TripId;
    readonly amount: Money | null;
  }): Promise<Result<null, DomainError>> {
    return this.trips.setBudgetGoalAmount(input.tripId, input.amount);
  }
}

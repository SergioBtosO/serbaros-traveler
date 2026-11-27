import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { Clock } from '@/shared/kernel/application/clock';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { newMetadata, touch } from '@/shared/kernel/domain/entity-metadata';
import type { RouteId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import type {
  CountryRef,
  PaintedCountries,
  PaintStyle,
  ToggleCountryOutcome,
} from '../domain/painted-country';
import { DEFAULT_ROUTE_STYLE, defaultBudgetSettings } from '../domain/plan-settings';
import { createTripPlan, toggleCountry, type TripPlan } from '../domain/trip-plan';
import { PLAN_ERRORS } from './plan-errors';
import type { PlanTripReader } from './plan-trip-reader';
import type { TripPlanRepository } from './trip-plan-repository';

export interface ToggleCountryInput {
  readonly tripId: TripId;
  readonly country: CountryRef;
  readonly brush: PaintStyle;
}

export interface ToggleCountryResult {
  readonly outcome: ToggleCountryOutcome;
  readonly paintedCountries: PaintedCountries;
}

/**
 * Comando ToggleCountry (RN-31, TV1-027): pinta, recolorea o desmarca un país con el pincel. Un viaje
 * recién creado aún no tiene plan: se crea aquí, con «Ruta 1» vacía y los ajustes por defecto en la
 * moneda base del viaje (legacy `normalizeTripObject`).
 */
export class ToggleCountry {
  constructor(
    private readonly plans: TripPlanRepository,
    private readonly trips: PlanTripReader,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: ToggleCountryInput): Promise<Result<ToggleCountryResult, DomainError>> {
    const current = await this.load(input.tripId);
    if (!current.ok) return current;

    const toggled = toggleCountry(current.value.plan, input.country, input.brush);
    if (!toggled.ok) return toggled;
    const now = this.clock.now();
    const plan: TripPlan = {
      ...toggled.value.plan,
      meta: current.value.isNew ? toggled.value.plan.meta : touch(toggled.value.plan.meta, now),
    };
    try {
      await this.plans.save(plan);
    } catch (cause) {
      return err(
        cause instanceof ConcurrencyConflictError
          ? PLAN_ERRORS.conflict()
          : PLAN_ERRORS.notPersisted(cause),
      );
    }
    return ok({ outcome: toggled.value.outcome, paintedCountries: plan.paintedCountries });
  }

  /** El plan guardado, o uno nuevo si el viaje existe y aún no tiene. */
  private async load(
    tripId: TripId,
  ): Promise<Result<{ plan: TripPlan; isNew: boolean }, DomainError>> {
    try {
      const existing = await this.plans.get(tripId);
      if (existing) return ok({ plan: existing, isNew: false });
      const currency = await this.trips.baseCurrency(tripId);
      if (!currency) return err(PLAN_ERRORS.tripNotFound());
      const now = this.clock.now();
      const created = createTripPlan({
        tripId,
        firstRouteId: this.ids.next() as RouteId,
        createdAt: now,
        budget: defaultBudgetSettings(currency),
        routeStyle: DEFAULT_ROUTE_STYLE,
        meta: newMetadata(now),
      });
      return created.ok ? ok({ plan: created.value, isNew: true }) : created;
    } catch (cause) {
      return err(PLAN_ERRORS.unavailable(cause));
    }
  }
}

import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { Clock } from '@/shared/kernel/application/clock';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { newMetadata, touch } from '@/shared/kernel/domain/entity-metadata';
import type { RouteId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { DEFAULT_ROUTE_STYLE, defaultBudgetSettings } from '../domain/plan-settings';
import { createTripPlan, type TripPlan } from '../domain/trip-plan';
import { PLAN_ERRORS } from './plan-errors';
import type { PlanTripReader } from './plan-trip-reader';
import type { TripPlanRepository } from './trip-plan-repository';

/** Lo que devuelve un cambio del dominio: el plan nuevo y el dato que el comando quiera informar. */
export interface PlanChange<T> {
  readonly plan: TripPlan;
  readonly value: T;
}

/**
 * Servicio de aplicación de los comandos del Planificador (S04): lee el plan, aplica un comando del
 * dominio, registra la escritura (`touch`) y guarda con control optimista (O2). Un viaje recién creado
 * aún no tiene plan: se crea aquí, con «Ruta 1» vacía y los ajustes por defecto en la moneda base del
 * viaje (legacy `normalizeTripObject`). Si el comando falla, no se guarda nada.
 */
export class PlanEditor {
  constructor(
    private readonly plans: TripPlanRepository,
    private readonly trips: PlanTripReader,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async edit<T>(
    tripId: TripId,
    change: (plan: TripPlan) => Result<PlanChange<T>, DomainError>,
  ): Promise<Result<PlanChange<T>, DomainError>> {
    const current = await this.load(tripId);
    if (!current.ok) return current;
    const changed = change(current.value.plan);
    if (!changed.ok) return changed;
    const plan: TripPlan = current.value.isNew
      ? changed.value.plan
      : { ...changed.value.plan, meta: touch(changed.value.plan.meta, this.clock.now()) };
    try {
      await this.plans.save(plan);
    } catch (cause) {
      return err(
        cause instanceof ConcurrencyConflictError
          ? PLAN_ERRORS.conflict()
          : PLAN_ERRORS.notPersisted(cause),
      );
    }
    return ok({ plan, value: changed.value.value });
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

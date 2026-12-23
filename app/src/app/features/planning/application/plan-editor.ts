import { ActivityLog, NoActivityLog } from '@/shared/kernel/application/activity-log';
import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { Clock } from '@/shared/kernel/application/clock';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { ActivityNote } from '@/shared/kernel/domain/activity';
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

/** Qué anota en la bitácora un comando que se ha guardado (RN-10); `null` si no anota nada. */
export type DescribeChange<T> = (before: TripPlan, change: PlanChange<T>) => ActivityNote | null;

/** Barrera de lectura: espera a que terminen las escrituras pendientes de `PlanEditor`. */
export interface PlanReadBarrier {
  whenIdle(tripId?: TripId): Promise<void>;
}

/**
 * Servicio de aplicación de los comandos del Planificador (S04): lee el plan, aplica un comando del
 * dominio, registra la escritura (`touch`) y guarda con control optimista (O2). Serializa las
 * escrituras por viaje para evitar conflictos optimistas entre pantallas y permite a las lecturas
 * esperar a que no queden guardados en curso.
 */
export class PlanEditor implements PlanReadBarrier {
  private readonly tails = new Map<TripId, Promise<void>>();
  private readonly listeners = new Set<(plan: TripPlan) => void>();

  constructor(
    private readonly plans: TripPlanRepository,
    private readonly trips: PlanTripReader,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly activity: ActivityLog = new NoActivityLog(),
  ) {}

  /** Suscribe un oyente a cada plan guardado; devuelve función para cancelar la suscripción. */
  subscribe(listener: (plan: TripPlan) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Espera a que terminen las ediciones en curso de un viaje (o de todos si se omite). */
  async whenIdle(tripId?: TripId): Promise<void> {
    if (tripId) {
      while (this.tails.has(tripId)) {
        await this.tails.get(tripId);
      }
      return;
    }
    while (this.tails.size > 0) {
      await Promise.all([...this.tails.values()]);
    }
  }

  /**
   * `describe` anota el cambio en la bitácora (RN-10) tras guardarlo. La bitácora no manda: si no se
   * puede escribir, el cambio sigue guardado.
   */
  async edit<T>(
    tripId: TripId,
    change: (plan: TripPlan) => Result<PlanChange<T>, DomainError>,
    describe?: DescribeChange<T>,
  ): Promise<Result<PlanChange<T>, DomainError>> {
    const previous = this.tails.get(tripId) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = previous.then(() => gate);
    this.tails.set(tripId, tail);

    try {
      await previous;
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
      const result: PlanChange<T> = { plan, value: changed.value.value };
      this.notify(plan);
      const note = describe?.(current.value.plan, result) ?? null;
      if (note) {
        try {
          await this.activity.record(tripId, note);
        } catch {
          // Bitácora no disponible: el cambio ya está guardado.
        }
      }
      return ok(result);
    } finally {
      if (this.tails.get(tripId) === tail) this.tails.delete(tripId);
      release();
    }
  }

  /** Avisa de un plan ya guardado. También lo llaman los comandos de los viajes de la cuenta. */
  notify(plan: TripPlan): void {
    for (const listener of [...this.listeners]) {
      try {
        listener(plan);
      } catch {
        // Un fallo en un oyente no invalida una escritura ya confirmada.
      }
    }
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

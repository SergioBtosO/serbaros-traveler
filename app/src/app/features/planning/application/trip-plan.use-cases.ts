import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { Instant } from '@/shared/kernel/domain/time';
import { routeDistanceKm, routeNights } from '../domain/route-metrics';
import { agendaRoute, copyTripPlan, validateTripPlan, type TripPlan } from '../domain/trip-plan';
import { estimateBudget } from '../domain/budget-estimate';
import { rateLookup } from './budget.use-cases';
import type { PlanReadBarrier } from './plan-editor';
import type { TravelRateCatalog } from './travel-rate-catalog';
import type { TripPlanRepository } from './trip-plan-repository';

/**
 * Comando interno RemoveTripPlan: lo usa la cascada de DeleteTrip (trips) por su ACL, dentro de su
 * transacción. Lanza si falla, así la transacción de quien lo llama se deshace.
 */
export class RemoveTripPlan {
  constructor(private readonly plans: TripPlanRepository) {}

  execute(tripId: TripId): Promise<void> {
    return this.plans.delete(tripId);
  }
}

/**
 * Comando interno CopyTripPlan: la parte de planning de DuplicateTrip (trips), dentro de su
 * transacción. Copia el plan con rutas y paradas nuevas (C7) y devuelve el mapa de paradas para que
 * trips remapee el itinerario de los integrantes. Un viaje sin plan devuelve un mapa vacío.
 */
export class CopyTripPlan {
  constructor(
    private readonly plans: TripPlanRepository,
    private readonly ids: IdGenerator,
  ) {}

  async execute(from: TripId, to: TripId, at: Instant): Promise<ReadonlyMap<StopId, StopId>> {
    const original = await this.plans.get(from);
    if (!original) return new Map();
    const copied = copyTripPlan(original, {
      tripId: to,
      meta: newMetadata(at),
      newId: () => this.ids.next(),
    });
    if (!copied.ok) throw new InvalidTripPlanError(copied.error.code);
    await this.plans.save(copied.value.plan);
    return copied.value.stopIdMap;
  }
}

/** Error de ImportTripPlan cuando el plan no cumple las invariantes. */
export class InvalidTripPlanError extends Error {
  override readonly name = 'InvalidTripPlanError';
  constructor(readonly code: string) {
    super(code);
  }
}

/**
 * Comando interno ImportTripPlan (migración e importación, TV1-022/024): valida el plan rehidratado
 * con `validateTripPlan` y lo guarda. Se llama dentro de la transacción del importador; lanza si el
 * plan no es válido o si ya existe (control optimista), para deshacerla.
 */
export class ImportTripPlan {
  constructor(private readonly plans: TripPlanRepository) {}

  async execute(plan: TripPlan): Promise<void> {
    const valid = validateTripPlan(plan);
    if (!valid.ok) throw new InvalidTripPlanError(valid.error.code);
    await this.plans.save(valid.value);
  }
}

/** Consulta GetTripPlanQuery: el plan completo de un viaje, o `null` si aún no tiene (export, S04). */
export class GetTripPlanQuery {
  constructor(
    private readonly plans: TripPlanRepository,
    private readonly barrier?: PlanReadBarrier,
  ) {}

  async execute(tripId: TripId): Promise<TripPlan | null> {
    await this.barrier?.whenIdle(tripId);
    return this.plans.get(tripId);
  }
}

export interface TripPlanCountrySummary {
  readonly key: string;
  readonly nameEs: string;
}

/** Resumen del plan de un viaje para otras features (dashboard, notificaciones). */
export interface TripPlanSummary {
  readonly tripId: TripId;
  /** Claves de los países de la ruta de agenda y/o pintados (RN-31). */
  readonly countryKeys: readonly string[];
  readonly countries?: readonly TripPlanCountrySummary[];
  /** Paradas, noches y km de la **ruta de agenda** (C2), sin los tramos cortados (RN-29). */
  readonly stops: number;
  readonly nights: number;
  readonly distanceKm: number;
  /**
   * Presupuesto estimado por persona de la ruta de agenda, en EUR y con el estilo del plan (legacy
   * `computeTripMetricsEur`, l. 8646): el dashboard lo multiplica por las personas efectivas (D-01).
   */
  readonly perPersonEstimateEur: Money;
}

/** Consulta GetPlanSummariesQuery. Un viaje sin plan todavía no aparece en el resultado. */
export class GetPlanSummariesQuery {
  constructor(
    private readonly plans: TripPlanRepository,
    private readonly catalog: TravelRateCatalog,
    private readonly barrier?: PlanReadBarrier,
  ) {}

  async execute(tripIds: readonly TripId[]): Promise<readonly TripPlanSummary[]> {
    await this.barrier?.whenIdle();
    const plans = await this.plans.getMany(tripIds);
    return plans.map((plan) => {
      const route = agendaRoute(plan);
      const countryMap = new Map<string, string>();
      for (const stop of route.stops) {
        if (stop.place.countryKey && !countryMap.has(stop.place.countryKey)) {
          countryMap.set(stop.place.countryKey, stop.place.countryNameEs || stop.place.countryKey);
        }
      }
      for (const [key, painted] of Object.entries(plan.paintedCountries)) {
        if (!countryMap.has(key)) {
          countryMap.set(key, painted.nameEs || key);
        }
      }
      const countries: TripPlanCountrySummary[] = [...countryMap.entries()].map(
        ([key, nameEs]) => ({
          key,
          nameEs,
        }),
      );
      return {
        tripId: plan.tripId,
        countryKeys: [...countryMap.keys()],
        countries,
        stops: route.stops.length,
        nights: routeNights(route),
        distanceKm: Math.round(routeDistanceKm(route)),
        perPersonEstimateEur: estimateBudget(
          route.stops,
          'EUR',
          rateLookup(this.catalog, plan.budget.tier),
        ).perPerson,
      };
    });
  }
}

/** Parada de la ruta de agenda para otras features (trips: itinerario de los integrantes, C11). */
export interface AgendaStop {
  readonly id: StopId;
  readonly name: string;
}

/** Consulta GetAgendaStopsQuery (TV1-029): las paradas de la ruta de agenda, en orden. */
export class GetAgendaStopsQuery {
  constructor(
    private readonly plans: TripPlanRepository,
    private readonly barrier?: PlanReadBarrier,
  ) {}

  async execute(tripId: TripId): Promise<readonly AgendaStop[]> {
    await this.barrier?.whenIdle(tripId);
    const plan = await this.plans.get(tripId);
    return plan ? agendaRoute(plan).stops.map((s) => ({ id: s.id, name: s.place.name })) : [];
  }
}

import type { TripId } from '@/shared/kernel/domain/ids';
import { routeDistanceKm, routeNights } from '../domain/route-metrics';
import { agendaRoute, validateTripPlan, type TripPlan } from '../domain/trip-plan';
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

/** Resumen del plan de un viaje para otras features (dashboard, notificaciones). */
export interface TripPlanSummary {
  readonly tripId: TripId;
  /** Claves de los países pintados (RN-31). */
  readonly countryKeys: readonly string[];
  /** Paradas, noches y km de la **ruta de agenda** (C2), sin los tramos cortados (RN-29). */
  readonly stops: number;
  readonly nights: number;
  readonly distanceKm: number;
}

/** Consulta GetPlanSummariesQuery. Un viaje sin plan todavía no aparece en el resultado. */
export class GetPlanSummariesQuery {
  constructor(private readonly plans: TripPlanRepository) {}

  async execute(tripIds: readonly TripId[]): Promise<readonly TripPlanSummary[]> {
    const plans = await this.plans.getMany(tripIds);
    return plans.map((plan) => {
      const route = agendaRoute(plan);
      return {
        tripId: plan.tripId,
        countryKeys: Object.keys(plan.paintedCountries),
        stops: route.stops.length,
        nights: routeNights(route),
        distanceKm: Math.round(routeDistanceKm(route)),
      };
    });
  }
}

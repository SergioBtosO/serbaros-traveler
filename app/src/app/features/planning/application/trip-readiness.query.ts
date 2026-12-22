import type { Clock } from '@/shared/kernel/application/clock';
import { tripTimeStatus, type TripTimeStatus } from '@/shared/kernel/domain/date-range';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { estimateBudget } from '../domain/budget-estimate';
import { routeDistanceKm, routeNights } from '../domain/route-metrics';
import { tripReadiness, type TripReadiness } from '../domain/trip-readiness';
import { agendaRoute } from '../domain/trip-plan';
import { rateLookup } from './budget.use-cases';
import type { PlanReadBarrier } from './plan-editor';
import type { PlanTripReader, TripOverview } from './plan-trip-reader';
import type { TravelRateCatalog } from './travel-rate-catalog';
import type { TripPlanRepository } from './trip-plan-repository';

/**
 * Resumen del viaje en el Planificador (P08, legacy `renderTripSummaryPanel`, l. 7740): estado
 * temporal (RN-08), preparación 0/3 (RN-09) y definición. Mira la **ruta de agenda** (C2), la que
 * gobierna Reservas, Agenda y Balance.
 */
export interface TripSummaryView {
  readonly time: TripTimeStatus;
  readonly readiness: TripReadiness;
  /** Ruta de agenda; `null` si el viaje aún no tiene plan. */
  readonly route: {
    readonly name: string;
    readonly stops: number;
    readonly nights: number;
    readonly km: number;
    readonly legs: number;
  } | null;
  /** Estimado por persona de la ruta de agenda, en la moneda del presupuesto del plan. */
  readonly perPerson: Money | null;
  readonly trip: TripOverview;
}

/** Consulta GetTripReadinessQuery (P08, RN-08, RN-09). `null` si el viaje no existe. */
export class GetTripReadinessQuery {
  constructor(
    private readonly plans: TripPlanRepository,
    private readonly trips: PlanTripReader,
    private readonly catalog: TravelRateCatalog,
    private readonly clock: Clock,
    private readonly barrier?: PlanReadBarrier,
  ) {}

  async execute(tripId: TripId): Promise<TripSummaryView | null> {
    await this.barrier?.whenIdle(tripId);
    const [trip, plan] = await Promise.all([this.trips.overview(tripId), this.plans.get(tripId)]);
    if (!trip) return null;
    const route = plan ? agendaRoute(plan) : null;
    const estimate =
      plan && route
        ? estimateBudget(
            route.stops,
            plan.budget.displayCurrency,
            rateLookup(this.catalog, plan.budget.tier),
          )
        : null;
    const perPerson = estimate?.perPerson ?? null;
    return {
      time: tripTimeStatus(trip.dates, this.clock.today()),
      readiness: tripReadiness({
        stops: route?.stops.length ?? 0,
        perPerson: perPerson ?? { amountMinor: 0, currency: trip.baseCurrency },
        confirmed: trip.confirmed,
      }),
      route: route
        ? {
            name: route.name,
            stops: route.stops.length,
            nights: routeNights(route),
            km: Math.round(routeDistanceKm(route)),
            legs: estimate?.legs ?? 0,
          }
        : null,
      perPerson,
      trip,
    };
  }
}

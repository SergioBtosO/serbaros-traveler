import type { Currency } from '@/shared/kernel/domain/currency';
import type { RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import { estimateBudget } from '../domain/budget-estimate';
import { agendaRoute } from '../domain/trip-plan';
import { rateLookup } from './budget.use-cases';
import type { PlanReadBarrier } from './plan-editor';
import type { TravelRateCatalog } from './travel-rate-catalog';
import type { TripPlanRepository } from './trip-plan-repository';

/**
 * Parada de la ruta de agenda tal como la necesitan Reservas (generar partidas, RN-39/42) y Agenda
 * (calendario, RN-47). Los importes son **por persona**, en la moneda del presupuesto del plan, con
 * las mismas reglas que la subpestaña Presupuesto (RN-33..35, D-02, D-13, D-17).
 */
export interface AgendaRoutePlanStop {
  readonly id: StopId;
  readonly name: string;
  readonly countryKey: string | null;
  readonly nights: number;
  /** Medio del tramo que llega a la parada; en el destino (1.ª) no se usa. */
  readonly transportFromPrev: TransportMode;
  /** `false` = tramo cortado (RN-29): no genera partida de transporte. */
  readonly connectedFromPrev: boolean;
  readonly lodgingPerPerson: Money;
  readonly foodPerPerson: Money;
  /** Coste por persona del tramo que llega aquí; `null` en el destino o si el tramo está cortado. */
  readonly legPerPerson: Money | null;
}

/** La ruta de agenda de un viaje (C2), con sus paradas en orden. */
export interface AgendaRoutePlan {
  readonly tripId: TripId;
  readonly routeId: RouteId;
  readonly routeName: string;
  readonly currency: Currency;
  readonly stops: readonly AgendaRoutePlanStop[];
}

/**
 * Consulta GetAgendaRoutePlanQuery (arranque de S05): la ruta de agenda con noches, tramos y
 * estimación por parada, para bookings y agenda. Es una proyección del plan, sin reglas nuevas.
 * `null` si el viaje aún no tiene plan.
 */
export class GetAgendaRoutePlanQuery {
  constructor(
    private readonly plans: TripPlanRepository,
    private readonly catalog: TravelRateCatalog,
    private readonly barrier?: PlanReadBarrier,
  ) {}

  async execute(tripId: TripId): Promise<AgendaRoutePlan | null> {
    await this.barrier?.whenIdle(tripId);
    const plan = await this.plans.get(tripId);
    if (!plan) return null;
    const route = agendaRoute(plan);
    const currency = plan.budget.displayCurrency;
    const estimate = estimateBudget(
      route.stops,
      currency,
      rateLookup(this.catalog, plan.budget.tier),
    );
    const byStop = new Map(estimate.stops.map((s) => [s.stopId, s]));
    return {
      tripId,
      routeId: route.id,
      routeName: route.name,
      currency,
      stops: route.stops.map((stop) => {
        const budget = byStop.get(stop.id);
        return {
          id: stop.id,
          name: stop.place.name,
          countryKey: stop.place.countryKey,
          nights: stop.nights,
          transportFromPrev: stop.transportFromPrev,
          connectedFromPrev: stop.connectedFromPrev,
          lodgingPerPerson: budget?.lodging ?? { amountMinor: 0, currency },
          foodPerPerson: budget?.food ?? { amountMinor: 0, currency },
          legPerPerson: budget?.leg?.connected ? budget.leg.cost : null,
        };
      }),
    };
  }
}

import type { Currency } from '@/shared/kernel/domain/currency';
import type { GeoPoint } from '@/shared/kernel/domain/geo-point';
import type { RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { CountryCategory } from '../domain/painted-country';
import type { BudgetTier } from '../domain/plan-settings';
import { routeDistanceKm, routeLegs, routeNights } from '../domain/route-metrics';
import { agendaRoute } from '../domain/trip-plan';
import type { GetAgendaRoutePlanQuery } from './agenda-route-plan.query';
import type { GetTripPlanQuery } from './trip-plan.use-cases';

/** Parada de la ruta de agenda tal como sale en el informe (importes por persona). */
export interface ReportPlanStop {
  readonly id: StopId;
  readonly name: string;
  readonly countryNameEs: string;
  readonly point: GeoPoint;
  readonly nights: number;
  /** Días de comida: las noches, más el día extra en la última parada (D-02, D-17). */
  readonly foodDays: number;
  readonly transportFromPrev: TransportMode;
  /** `false` = tramo cortado (RN-29). En la 1.ª parada no se usa. */
  readonly connectedFromPrev: boolean;
  /** Km del tramo que llega a la parada; `null` en la 1.ª. */
  readonly legKm: number | null;
  readonly lodging: Money;
  readonly food: Money;
  /** Coste del tramo que llega aquí; `null` en la 1.ª o si el tramo está cortado. */
  readonly leg: Money | null;
}

/** País pintado (RN-31), con su nombre en español y su color. */
export interface ReportPlanCountry {
  readonly key: string;
  readonly nameEs: string;
  readonly color: string;
  readonly category: CountryCategory;
}

/**
 * Lo que el informe (TV1-037) necesita del plan: la **ruta de agenda** (D-49) con su estimación por
 * persona, los países pintados y el color de la ruta para el mapa. Es una proyección: las cifras son
 * las de `GetAgendaRoutePlanQuery` (mismas reglas que Presupuesto, Reservas y Agenda).
 */
export interface ReportPlan {
  readonly tripId: TripId;
  readonly currency: Currency;
  readonly budgetTier: BudgetTier;
  readonly routeId: RouteId;
  readonly routeName: string;
  readonly stops: readonly ReportPlanStop[];
  /** Km sin los tramos cortados (RN-29), redondeados. */
  readonly distanceKm: number;
  readonly nights: number;
  /** Tramos conectados (los que suman transporte). */
  readonly connectedLegs: number;
  /** Países pintados, por nombre en español. */
  readonly paintedCountries: readonly ReportPlanCountry[];
  /** Color de las líneas de la ruta (estilo del plan). */
  readonly routeColor: string;
}

/**
 * Consulta GetReportPlanQuery (S06, TV1-037): el plan de un viaje para el informe y el PNG del mapa.
 * Se compone de las dos consultas públicas de planning para no duplicar reglas. `null` si el viaje
 * aún no tiene plan.
 */
export class GetReportPlanQuery {
  constructor(
    private readonly plans: GetTripPlanQuery,
    private readonly agendaPlans: GetAgendaRoutePlanQuery,
  ) {}

  async execute(tripId: TripId): Promise<ReportPlan | null> {
    const [plan, agendaPlan] = await Promise.all([
      this.plans.execute(tripId),
      this.agendaPlans.execute(tripId),
    ]);
    if (!plan || !agendaPlan) return null;
    const route = agendaRoute(plan);
    const kmByStop = new Map(routeLegs(route).map((leg) => [leg.toStopId, leg.distanceKm]));
    const estimates = new Map(agendaPlan.stops.map((s) => [s.id, s]));
    const last = route.stops.length - 1;
    const stops = route.stops.map((stop, index): ReportPlanStop => {
      const estimate = estimates.get(stop.id);
      const zero = { amountMinor: 0, currency: agendaPlan.currency };
      const km = kmByStop.get(stop.id);
      return {
        id: stop.id,
        name: stop.place.name,
        countryNameEs: stop.place.countryNameEs,
        point: stop.place.point,
        nights: stop.nights,
        foodDays: stop.nights + (index === last ? 1 : 0),
        transportFromPrev: stop.transportFromPrev,
        connectedFromPrev: stop.connectedFromPrev,
        legKm: km === undefined ? null : Math.round(km),
        lodging: estimate?.lodgingPerPerson ?? zero,
        food: estimate?.foodPerPerson ?? zero,
        leg: index > 0 ? (estimate?.legPerPerson ?? null) : null,
      };
    });
    const paintedCountries = Object.entries(plan.paintedCountries)
      .map(([key, c]) => ({ key, nameEs: c.nameEs, color: c.color, category: c.category }))
      .sort((a, b) => a.nameEs.localeCompare(b.nameEs, 'es'));
    return {
      tripId,
      currency: agendaPlan.currency,
      budgetTier: plan.budget.tier,
      routeId: route.id,
      routeName: route.name,
      stops,
      distanceKm: Math.round(routeDistanceKm(route)),
      nights: routeNights(route),
      connectedLegs: stops.filter((s) => s.leg !== null).length,
      paintedCountries,
      routeColor: plan.routeStyle.color,
    };
  }
}

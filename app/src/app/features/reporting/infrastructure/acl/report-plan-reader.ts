import { Injectable, inject } from '@angular/core';
import {
  GetReportPlanQuery,
  type ReportPlan,
  type ReportPlanStop,
} from '@/features/planning/public-api';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { TripId } from '@/shared/kernel/domain/ids';
import { roundHalfEven, type Money } from '@/shared/kernel/domain/money';
import { ReportPlanReader } from '../../application/report-ports';
import {
  ATLAS_COUNTRY_COUNT,
  type ReportMap,
  type ReportPlanData,
  type ReportRoute,
  type ReportStop,
  type ReportTransport,
} from '../../application/trip-report-model';

/** Estilo de presupuesto (legacy `tierLabels`, L11957). */
const TIER_LABELS: Readonly<Record<ReportPlan['budgetTier'], string>> = {
  budget: 'Mochilero',
  mid: 'Estándar',
  comfort: 'Confort',
};

/** Medio de transporte (legacy `TRANSPORT_MODES`, l. 5454). */
const TRANSPORT_LABELS: Readonly<Record<ReportPlanStop['transportFromPrev'], string>> = {
  plane: 'Avión',
  train: 'Tren',
  bus: 'Bus',
  car: 'Automóvil',
  moto: 'Moto',
  walk: 'Caminando',
  ship: 'Barco',
};

/** Categoría del país (legacy `CATEGORIES`, l. 5442). */
const CATEGORY_LABELS: Readonly<Record<string, string>> = {
  visited: 'Visitado',
  wishlist: 'Próximo destino',
  favorite: 'Favorito',
  lived: 'Viví aquí',
  custom: 'Personalizado',
};

const money = (amountMinor: number, currency: Currency): Money => ({ amountMinor, currency });
const total = (values: readonly Money[], currency: Currency): Money =>
  money(
    values.reduce((sum, v) => sum + v.amountMinor, 0),
    currency,
  );
/** Tarifa media (half-even, D-13) o `null` si no hay cantidad. */
const perUnit = (value: Money, quantity: number): Money | null =>
  quantity > 0 ? money(roundHalfEven(value.amountMinor / quantity), value.currency) : null;

function transportOf(stop: ReportPlanStop, index: number): ReportTransport {
  if (index === 0) return { kind: 'start' };
  if (!stop.connectedFromPrev || !stop.leg) return { kind: 'disconnected' };
  return {
    kind: 'leg',
    mode: TRANSPORT_LABELS[stop.transportFromPrev],
    km: stop.legKm ?? 0,
    perPerson: stop.leg,
  };
}

function toReportStop(stop: ReportPlanStop, index: number, currency: Currency): ReportStop {
  const leg = index > 0 && stop.connectedFromPrev && stop.leg ? stop.leg : money(0, currency);
  return {
    name: stop.name,
    country: stop.countryNameEs,
    transport: transportOf(stop, index),
    nights: stop.nights,
    lodging: stop.lodging,
    lodgingPerNight: perUnit(stop.lodging, stop.nights),
    food: stop.food,
    foodPerDay: perUnit(stop.food, stop.foodDays),
    subtotal: total([stop.lodging, stop.food, leg], currency),
  };
}

/** Ruta del informe con sus totales por persona (legacy `calculateFullBudgetSummary`). */
export function toReportRoute(plan: ReportPlan): ReportRoute | null {
  if (plan.stops.length === 0) return null;
  const currency = plan.currency;
  const stops = plan.stops.map((s, i) => toReportStop(s, i, currency));
  const lodgingTotal = total(
    stops.map((s) => s.lodging),
    currency,
  );
  const foodTotal = total(
    stops.map((s) => s.food),
    currency,
  );
  const transportTotal = total(
    plan.stops.flatMap((s, i) => (i > 0 && s.connectedFromPrev && s.leg ? [s.leg] : [])),
    currency,
  );
  return {
    routeName: plan.routeName,
    distanceKm: plan.distanceKm,
    nights: plan.nights,
    connectedLegs: plan.connectedLegs,
    stops,
    lodgingTotal,
    avgLodgingPerNight: perUnit(lodgingTotal, plan.nights) ?? money(0, currency),
    foodTotal,
    transportTotal,
    totalPerPerson: total([lodgingTotal, foodTotal, transportTotal], currency),
  };
}

/** Lo que pinta el PNG: países, paradas y tramos conectados de la ruta de agenda. */
export function toReportMap(plan: ReportPlan): ReportMap {
  const legs = plan.stops.flatMap((stop, i) => {
    const prev = plan.stops[i - 1];
    return prev && stop.connectedFromPrev
      ? [{ from: prev.point, to: stop.point, mode: stop.transportFromPrev }]
      : [];
  });
  return {
    paintedCountries: new Map(plan.paintedCountries.map((c) => [c.key, c.color])),
    stops: plan.stops.map((s) => ({ lat: s.point.lat, lon: s.point.lon, label: s.name })),
    legs,
    routeColor: plan.routeColor,
    stats: {
      countries: plan.paintedCountries.length,
      totalCountries: ATLAS_COUNTRY_COUNT,
      cities: plan.stops.length,
      distanceKm: plan.distanceKm,
    },
  };
}

export function toReportPlanData(plan: ReportPlan): ReportPlanData {
  return {
    section: {
      currency: plan.currency,
      budgetTier: TIER_LABELS[plan.budgetTier],
      paintedCountries: plan.paintedCountries.map((c) => ({
        name: c.nameEs,
        color: c.color,
        category: CATEGORY_LABELS[c.category] ?? 'Pintado',
      })),
      totalCountries: ATLAS_COUNTRY_COUNT,
      route: toReportRoute(plan),
    },
    map: toReportMap(plan),
  };
}

/**
 * Adaptador ACL de `ReportPlanReader` sobre `GetReportPlanQuery` de planning (DR-07): **ruta de
 * agenda** (D-49). Las cifras son las de Presupuesto, Reservas y Agenda; aquí solo se suman.
 */
@Injectable()
export class PlanningReportPlanReader extends ReportPlanReader {
  private readonly query = inject(GetReportPlanQuery);

  async read(tripId: TripId): Promise<ReportPlanData | null> {
    const plan = await this.query.execute(tripId);
    return plan ? toReportPlanData(plan) : null;
  }
}

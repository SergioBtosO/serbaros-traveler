import type { RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import { apiMetadata, known, toTransport } from '@/shared/infrastructure/http/api-mapping';
import type { Schemas } from '@/shared/infrastructure/http/traveler-api';
import {
  COUNTRY_CATEGORIES,
  type CountryKey,
  type PaintedCountries,
  type PaintStyle,
} from '../../domain/painted-country';
import { BUDGET_TIERS } from '../../domain/plan-settings';
import type { CustomRates, Place, Stop } from '../../domain/stop';
import type { TripPlan } from '../../domain/trip-plan';

const toPaint = (value: Schemas['PaintStyle']): PaintStyle => ({
  color: value.color,
  category: known(COUNTRY_CATEGORIES, value.category, 'custom'),
});

const toRates = ({ lodging, food, leg }: Schemas['CustomRates']): CustomRates => ({
  ...(lodging ? { lodging } : {}),
  ...(food ? { food } : {}),
  ...(leg ? { leg } : {}),
});

const toStop = (value: Schemas['Stop']): Stop => ({
  id: value.id as StopId,
  place: { ...value.place, countryKey: value.place.countryKey as CountryKey | null },
  nights: value.nights,
  transportFromPrev: toTransport(value.transportFromPrev),
  connectedFromPrev: value.connectedFromPrev,
  customRates: toRates(value.customRates),
  paint: toPaint(value.paint),
});

const toCountries = (values: readonly Schemas['PaintedCountry'][]): PaintedCountries =>
  Object.fromEntries(
    values.map((c) => [c.countryKey, { ...toPaint(c.paint), nameEs: c.nameEs, nameEn: c.nameEn }]),
  );

/** @param editing la ruta que edita esta persona; no forma parte del plan compartido. */
export function toPlan(value: Schemas['TripPlan'], editing: string | null): TripPlan {
  const routes = value.routes.map((route) => ({
    id: route.id as RouteId,
    name: route.name,
    createdAt: route.createdAt as Instant,
    stops: route.stops.map(toStop),
  }));
  const agendaRouteId = value.agendaRouteId as RouteId;
  return {
    tripId: value.tripId as TripId,
    routes,
    agendaRouteId,
    editingRouteId: routes.find((r) => r.id === editing)?.id ?? agendaRouteId,
    paintedCountries: toCountries(value.paintedCountries),
    budget: { ...value.budget, tier: known(BUDGET_TIERS, value.budget.tier, 'mid') },
    routeStyle: value.routeStyle,
    meta: apiMetadata(value.version),
  };
}

export const fromPlace = (place: Place): Schemas['Place'] => ({
  name: place.name,
  countryKey: place.countryKey,
  countryNameEs: place.countryNameEs,
  countryNameEn: place.countryNameEn,
  point: { lat: place.point.lat, lon: place.point.lon },
});

export const fromPaint = ({ color, category }: PaintStyle): Schemas['PaintStyle'] => ({
  color,
  category,
});

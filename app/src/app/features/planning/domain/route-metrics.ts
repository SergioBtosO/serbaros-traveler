import { haversineKm } from '@/shared/kernel/domain/geo-point';
import type { StopId } from '@/shared/kernel/domain/ids';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { Route } from './route';

/** Tramo entre dos paradas consecutivas. */
export interface Leg {
  readonly fromStopId: StopId;
  readonly toStopId: StopId;
  readonly mode: TransportMode;
  /** `false` = tramo cortado (RN-29). */
  readonly connected: boolean;
  readonly distanceKm: number;
}

/** Tramos de la ruta, en orden. */
export function routeLegs(route: Route): Leg[] {
  return route.stops.slice(1).map((stop, i) => {
    const from = route.stops[i];
    return {
      fromStopId: from.id,
      toStopId: stop.id,
      mode: stop.transportFromPrev,
      connected: stop.connectedFromPrev,
      distanceKm: haversineKm(from.place.point, stop.place.point),
    };
  });
}

/** Km de la ruta sin los tramos cortados (RN-29, `calculateTotalRouteKm`). */
export const routeDistanceKm = (route: Route): number =>
  routeLegs(route)
    .filter((leg) => leg.connected)
    .reduce((sum, leg) => sum + leg.distanceKm, 0);

/** Noches totales de la ruta. */
export const routeNights = (route: Route): number =>
  route.stops.reduce((sum, stop) => sum + stop.nights, 0);

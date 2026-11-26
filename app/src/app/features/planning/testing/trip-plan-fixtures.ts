import { newMetadata, touch } from '@/shared/kernel/domain/entity-metadata';
import type { RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import { parseCountryKey, type PaintStyle } from '../domain/painted-country';
import { DEFAULT_ROUTE_STYLE, defaultBudgetSettings } from '../domain/plan-settings';
import type { Place } from '../domain/stop';
import { addStop, createTripPlan, type TripPlan } from '../domain/trip-plan';

/** Fixtures sintéticos de planes de viaje. */
const uuid = (block: string, n: number) =>
  `00000000-0000-4000-8000-${block}${String(n).padStart(4, '0')}`;
export const planTripId = (n: number) => uuid('00000001', n) as TripId;
export const routeId = (n: number) => uuid('00000003', n) as RouteId;
export const stopId = (n: number) => uuid('00000004', n) as StopId;

const VISITED: PaintStyle = { color: '#10b981', category: 'visited' };
const place = (name: string, key: string, lat: number, lon: number): Place => ({
  name,
  countryKey: parseCountryKey(key),
  countryNameEs: name,
  countryNameEn: name,
  point: { lat, lon },
});
const TOKYO = place('Tokio', '392', 35.68, 139.69);
const KYOTO = place('Kioto', '392', 35.01, 135.77);
const SEOUL = place('Seúl', '410', 37.57, 126.98);

/** Plan con «Ruta 1» de Tokio → Kioto → Seúl y dos países pintados. */
export function samplePlan(n = 1, at = '2026-11-25T10:00:00.000Z'): TripPlan {
  const created = createTripPlan({
    tripId: planTripId(n),
    firstRouteId: routeId(n * 10),
    createdAt: at as Instant,
    budget: defaultBudgetSettings('EUR'),
    routeStyle: DEFAULT_ROUTE_STYLE,
    meta: newMetadata(at as Instant),
  });
  if (!created.ok) throw new Error(created.error.code);
  let plan = created.value;
  [TOKYO, KYOTO, SEOUL].forEach((p, i) => {
    const added = addStop(
      plan,
      routeId(n * 10),
      { id: stopId(n * 10 + i), place: p, paint: VISITED, nights: i === 0 ? 0 : 2 },
      { autoPaintCountry: { key: p.countryKey!, nameEs: p.name, nameEn: p.name } },
    );
    if (!added.ok) throw new Error(added.error.code);
    plan = added.value.plan;
  });
  return plan;
}

export const nextPlanVersion = (plan: TripPlan, at: string): TripPlan => ({
  ...plan,
  meta: touch(plan.meta, at as Instant),
});

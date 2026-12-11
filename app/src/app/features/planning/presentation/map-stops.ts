import { normalizeForComparison } from '@/shared/kernel/domain/text';
import type { Stop } from '../domain/stop';
import { CATEGORY_LABELS } from './country-categories';
import type { RouteStyle } from '../domain/plan-settings';
import type { MapLeg, MapRouteStyle, MapStop } from './map/map-view-model';
import { TRANSPORT_COLORS, TRANSPORT_LABELS } from './transport-modes';

const START_STOP_COLOR = '#3b82f6';
const NORMAL_STOP_COLOR = '#10b981';
// Violeta: el rojo parecía un error (aviso del usuario, 11-dic-2026).
const END_STOP_COLOR = '#a855f7';

/** Color del pin de la parada `index` en una ruta de `total`: destino azul, última violeta, el resto verde. */
export function stopPinColor(index: number, total: number): string {
  if (index === 0) return START_STOP_COLOR;
  return index === total - 1 ? END_STOP_COLOR : NORMAL_STOP_COLOR;
}

/**
 * Pines del mapa a partir de las paradas de la ruta:
 * - Destino inicial: azul (`#3b82f6`)
 * - Parada normal: verde (`#10b981`)
 * - Parada final: violeta (`#a855f7`)
 * - Inicio y fin en la misma ciudad: doble color azul + violeta
 */
export function toMapStops(stops: readonly Stop[]): readonly MapStop[] {
  const groups = new Map<string, { stop: Stop; numbers: number[] }>();
  stops.forEach((stop, index) => {
    const id = `${stop.place.point.lat.toFixed(3)}_${stop.place.point.lon.toFixed(3)}`;
    const group = groups.get(id);
    if (group) {
      group.stop = stop;
      group.numbers.push(index + 1);
    } else groups.set(id, { stop, numbers: [index + 1] });
  });
  return [...groups.entries()].map(([id, { stop, numbers }]) => {
    const { place, paint } = stop;
    const repeated = numbers.length > 1;
    const isStart = numbers.includes(1);
    const isEnd = stops.length > 1 && numbers.includes(stops.length);
    const color = isStart ? START_STOP_COLOR : isEnd ? END_STOP_COLOR : NORMAL_STOP_COLOR;
    const endColor = isStart && isEnd ? END_STOP_COLOR : undefined;
    const visits = numbers.map((n) => `#${n}`).join(', ');
    return {
      id,
      lat: place.point.lat,
      lon: place.point.lon,
      color,
      ...(endColor ? { endColor } : {}),
      label: repeated ? `${place.name} (${numbers.join(',')})` : place.name,
      repeated,
      tooltip: {
        title: place.countryNameEs ? `${place.name} (${place.countryNameEs})` : place.name,
        // Como el legacy (l. 6468): el tooltip invita a centrar el mapa (P14).
        detail: repeated
          ? `Visitada ${numbers.length} veces (Paradas ${visits}) • Clic para centrar`
          : `Parada ${visits} • ${CATEGORY_LABELS[paint.category]} • Clic para centrar`,
        color,
      },
    };
  });
}

/**
 * Veces que un lugar ya está en la ruta (RN-26, legacy l. 7433): mismo nombre normalizado y a menos de
 * 0,25° en latitud y longitud.
 */
export function timesInRoute(
  stops: readonly Stop[],
  place: { readonly name: string; readonly point: { readonly lat: number; readonly lon: number } },
): number {
  const name = normalizeForComparison(place.name);
  return stops.filter(
    (s) =>
      normalizeForComparison(s.place.name) === name &&
      Math.abs(s.place.point.lat - place.point.lat) < 0.25 &&
      Math.abs(s.place.point.lon - place.point.lon) < 0.25,
  ).length;
}

/**
 * Tramos que dibuja el mapa (legacy l. 6197–6235): sin los cortados (RN-29) ni los que unen dos paradas
 * en el mismo sitio. El color sale del modo de la ruta: único, según el transporte o según la parada de
 * llegada. Con «Ver ruta» apagado no hay tramos.
 */
export function toMapLegs(stops: readonly Stop[], style: RouteStyle): readonly MapLeg[] {
  if (!style.showRoutes) return [];
  const visits = new Map<string, number>();
  const key = (p: { lat: number; lon: number }) => `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;
  return stops.slice(1).flatMap((to, i) => {
    const from = stops[i];
    const a = from.place.point;
    const b = to.place.point;
    if (!to.connectedFromPrev) return [];
    if (Math.abs(a.lat - b.lat) < 0.001 && Math.abs(a.lon - b.lon) < 0.001) return [];
    const pair = [key(a), key(b)].sort().join('|');
    const occurrence = (visits.get(pair) ?? 0) + 1;
    visits.set(pair, occurrence);
    const mode = to.transportFromPrev;
    const color =
      style.colorMode === 'transport'
        ? TRANSPORT_COLORS[mode]
        : style.colorMode === 'target'
          ? to.paint.color
          : style.color;
    return [
      {
        id: to.id,
        from: a,
        to: b,
        color,
        occurrence,
        transport: mode,
        transportColor: TRANSPORT_COLORS[mode],
        tooltip: {
          title: `${from.place.name} → ${to.place.name}`,
          detail: `Transporte: ${TRANSPORT_LABELS[mode]}`,
          color: TRANSPORT_COLORS[mode],
        },
      },
    ];
  });
}

/** Lo que el motor necesita del estilo de la ruta. */
export const toMapRouteStyle = (style: RouteStyle): MapRouteStyle => ({
  curveStyle: style.curveStyle,
  dashStyle: style.dashStyle,
  width: style.width,
  curvature: style.curvature,
  opacity: style.opacity,
  showArrows: style.showArrows,
});

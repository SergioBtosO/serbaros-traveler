import { geoDistance, geoInterpolate, type GeoPath, type GeoPermissibleObjects } from 'd3-geo';
import type { MapLeg, MapRouteStyle } from './map-view-model';

/** Punto proyectado del mapa, o `null` si la proyección no lo puede dibujar. */
type Project = (lonLat: [number, number]) => [number, number] | null;

/** Trazado de un tramo y dónde van su flecha y su insignia (legacy l. 6240–6340). */
export interface LegGeometry {
  readonly d: string;
  /** Punto medio del trazado (insignia del transporte). */
  readonly mid: readonly [number, number];
  /** Punta de la flecha y su ángulo en grados. */
  readonly arrow: { readonly x: number; readonly y: number; readonly angle: number };
}

export interface GeometryContext {
  readonly project: Project;
  readonly path: GeoPath<unknown, GeoPermissibleObjects>;
  /** En el globo: siempre geodésica y nada en la cara oculta. */
  readonly globe: boolean;
  /** Centro visible del globo `[lon, lat]`, para descartar la cara oculta. */
  readonly center: [number, number];
}

/** Separación máxima del arco en píxeles (legacy `Math.min(..., 180)`). */
const MAX_ARC_OFFSET = 180;
/** Posición de la flecha en el trazado (legacy: 0,66 en arcos y 0,62 en rectas; 0,58 en geodésicas). */
const ARROW_T = { arc: 0.66, straight: 0.62, geodesic: 0.58 } as const;

const toLonLat = (p: { lat: number; lon: number }): [number, number] => [p.lon, p.lat];
const degrees = (dx: number, dy: number) => (Math.atan2(dy, dx) * 180) / Math.PI;

/**
 * Geometría de un tramo. `null` si no se puede dibujar: en el globo, cuando el tramo queda en la cara
 * oculta; en las planas, si un extremo no se proyecta.
 */
export function legGeometry(
  leg: MapLeg,
  style: MapRouteStyle,
  ctx: GeometryContext,
): LegGeometry | null {
  const from = toLonLat(leg.from);
  const to = toLonLat(leg.to);
  if (ctx.globe || style.curveStyle === 'geodesic') return geodesic(from, to, ctx);

  const p1 = ctx.project(from);
  const p2 = ctx.project(to);
  if (!p1 || !p2) return null;
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const dist = Math.hypot(dx, dy);

  if (style.curveStyle === 'straight' || style.curvature === 0 || dist < 2) {
    const t = ARROW_T.straight;
    return {
      d: `M${p1[0]},${p1[1]}L${p2[0]},${p2[1]}`,
      mid: [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2],
      arrow: { x: p1[0] + dx * t, y: p1[1] + dy * t, angle: degrees(dx, dy) },
    };
  }

  // Arco cuadrático: las repeticiones del mismo par se separan un 28 % más cada dos (ida y vuelta).
  const factor = (style.curvature / 100) * 0.45;
  const extra = 1 + Math.floor((leg.occurrence - 1) / 2) * 0.28;
  const offset = Math.min(dist * factor * extra, MAX_ARC_OFFSET);
  const cx = (p1[0] + p2[0]) / 2 + (-dy / dist) * offset;
  const cy = (p1[1] + p2[1]) / 2 + (dx / dist) * offset;
  const at = (t: number, a: number, c: number, b: number) =>
    (1 - t) * (1 - t) * a + 2 * (1 - t) * t * c + t * t * b;
  const t = ARROW_T.arc;
  return {
    d: `M${p1[0]},${p1[1]}Q${cx},${cy} ${p2[0]},${p2[1]}`,
    mid: [at(0.5, p1[0], cx, p2[0]), at(0.5, p1[1], cy, p2[1])],
    arrow: {
      x: at(t, p1[0], cx, p2[0]),
      y: at(t, p1[1], cy, p2[1]),
      angle: degrees(
        2 * (1 - t) * (cx - p1[0]) + 2 * t * (p2[0] - cx),
        2 * (1 - t) * (cy - p1[1]) + 2 * t * (p2[1] - cy),
      ),
    },
  };
}

function geodesic(
  from: [number, number],
  to: [number, number],
  ctx: GeometryContext,
): LegGeometry | null {
  const d = ctx.path({ type: 'LineString', coordinates: [from, to] });
  if (!d) return null;
  const along = geoInterpolate(from, to);
  const visible = (p: [number, number]) => !ctx.globe || geoDistance(p, ctx.center) <= Math.PI / 2;
  const midLonLat = along(0.5);
  const tipLonLat = along(ARROW_T.geodesic);
  const mid = visible(midLonLat) ? ctx.project(midLonLat) : null;
  const tip = visible(tipLonLat) ? ctx.project(tipLonLat) : null;
  const before = ctx.project(along(ARROW_T.geodesic - 0.02));
  return {
    d,
    // Si el centro del tramo queda detrás del globo, la flecha y la insignia no se dibujan.
    mid: mid ?? [Number.NaN, Number.NaN],
    arrow:
      tip && before
        ? { x: tip[0], y: tip[1], angle: degrees(tip[0] - before[0], tip[1] - before[1]) }
        : { x: Number.NaN, y: Number.NaN, angle: 0 },
  };
}

/** Patrón de guiones (legacy `getRouteDashArray`, l. 6179), en píxeles de pantalla. */
export function dashArray(style: MapRouteStyle): string | null {
  const w = style.width;
  switch (style.dashStyle) {
    case 'solid':
      return null;
    case 'dotted':
      return `${w * 0.8} ${w * 2.2}`;
    case 'dashed':
      return `${w * 3.8} ${w * 2.4}`;
    default:
      return `${w * 3.2} ${w * 2.1}`;
  }
}

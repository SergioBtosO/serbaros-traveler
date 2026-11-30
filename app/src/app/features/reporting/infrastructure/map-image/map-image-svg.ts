import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { create } from 'd3-selection';
import type { Feature, Geometry } from 'geojson';
import type { ReportMap, ReportMapPoint } from '../../application/trip-report-model';
import { transportIcon } from './transport-icons';

/** País del atlas para dibujar. */
export interface AtlasCountry {
  readonly key: string;
  readonly feature: Feature<Geometry>;
}

/** Tamaño lógico del SVG; el PNG sale a ×2 (1600 × 900, ADR-004 S6 y legacy `canvas ×2`). */
export const MAP_WIDTH = 800;
export const MAP_HEIGHT = 450;

/**
 * Tema de exportación (legacy `captureMapAsDataUrl`): fondo `#020617` en el PNG y en el recuadro del
 * informe, países sin pintar en pizarra y texto claro. Es fijo: el PNG no depende del tema de la app.
 */
export const EXPORT_THEME = {
  background: '#020617',
  sphere: '#0b1224',
  land: '#1e293b',
  border: '#334155',
  text: '#f8fafc',
  textHalo: '#020617',
  stop: '#f8fafc',
  badge: '#0f172a',
  /** Fuentes del sistema: un SVG pintado como imagen no carga las fuentes web de la app. */
  font: 'Inter, "Segoe UI", Arial, sans-serif',
} as const;

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const color = (value: string, fallback: string) => (HEX_COLOR.test(value) ? value : fallback);

/** Altura del arco: el 35 % por defecto del estilo de ruta, con el tope de 180 px del legacy. */
const ARC_FACTOR = 0.35 * 0.45;
const MAX_ARC = 180;

/** Texto de la marca (legacy: «Traveler by Serbaros • N países (P%) • C ciudades • K km»). */
export function watermarkText(stats: ReportMap['stats']): string {
  const pct =
    stats.totalCountries > 0 ? Math.round((stats.countries / stats.totalCountries) * 100) : 0;
  const km = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 }).format(stats.distanceKm);
  return `Traveler by Serbaros • ${stats.countries} países (${pct} %) • ${stats.cities} ciudades • ${km} km`;
}

/**
 * Construye el SVG del mapa del informe con D3, sin montarlo en la página: Natural Earth, países
 * pintados, tramos conectados de la ruta de agenda con su icono de transporte como `<path>`, paradas
 * con su nombre y la marca. Todo el texto entra con `.text()` (sin HTML).
 */
export function buildMapSvg(countries: readonly AtlasCountry[], map: ReportMap): SVGSVGElement {
  const projection = geoNaturalEarth1().fitExtent(
    [
      [12, 12],
      [MAP_WIDTH - 12, MAP_HEIGHT - 36],
    ],
    { type: 'Sphere' },
  );
  const path = geoPath(projection);
  const project = (p: ReportMapPoint) => projection([p.lon, p.lat]);
  const routeColor = color(map.routeColor, '#38bdf8');

  const svg = create('svg')
    .attr('xmlns', 'http://www.w3.org/2000/svg')
    .attr('width', MAP_WIDTH)
    .attr('height', MAP_HEIGHT)
    .attr('viewBox', `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`)
    .attr('font-family', EXPORT_THEME.font);

  svg
    .append('rect')
    .attr('width', MAP_WIDTH)
    .attr('height', MAP_HEIGHT)
    .attr('fill', EXPORT_THEME.background);
  svg
    .append('path')
    .attr('d', path({ type: 'Sphere' }) ?? '')
    .attr('fill', EXPORT_THEME.sphere);

  svg
    .append('g')
    .attr('data-layer', 'countries')
    .selectAll('path')
    .data(countries)
    .join('path')
    .attr('d', (c) => path(c.feature) ?? '')
    .attr('data-key', (c) => c.key)
    .attr('fill', (c) => color(map.paintedCountries.get(c.key) ?? '', EXPORT_THEME.land))
    .attr('stroke', EXPORT_THEME.border)
    .attr('stroke-width', 0.4);

  const legs = svg.append('g').attr('data-layer', 'legs');
  for (const leg of map.legs) {
    const a = project(leg.from);
    const b = project(leg.to);
    if (!a || !b) continue;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dist = Math.hypot(dx, dy);
    const offset = dist < 2 ? 0 : Math.min(dist * ARC_FACTOR, MAX_ARC);
    const cx = (a[0] + b[0]) / 2 + (dist ? (-dy / dist) * offset : 0);
    const cy = (a[1] + b[1]) / 2 + (dist ? (dx / dist) * offset : 0);
    legs
      .append('path')
      .attr('d', `M${a[0]},${a[1]}Q${cx},${cy} ${b[0]},${b[1]}`)
      .attr('fill', 'none')
      .attr('stroke', routeColor)
      .attr('stroke-width', 2.2)
      .attr('stroke-opacity', 0.9)
      .attr('stroke-linecap', 'round');
    const mx = 0.25 * a[0] + 0.5 * cx + 0.25 * b[0];
    const my = 0.25 * a[1] + 0.5 * cy + 0.25 * b[1];
    const badge = legs
      .append('g')
      .attr('data-mode', leg.mode)
      .attr('transform', `translate(${mx},${my})`);
    badge
      .append('circle')
      .attr('r', 8)
      .attr('fill', EXPORT_THEME.badge)
      .attr('stroke', routeColor)
      .attr('stroke-width', 1.2);
    const icon = badge
      .append('g')
      .attr('transform', 'translate(-5,-5) scale(0.4167)')
      .attr('fill', 'none')
      .attr('stroke', EXPORT_THEME.text)
      .attr('stroke-width', 2)
      .attr('stroke-linecap', 'round')
      .attr('stroke-linejoin', 'round');
    for (const shape of transportIcon(leg.mode)) {
      const el = icon.append(shape.tag);
      for (const [name, value] of Object.entries(shape.attrs)) el.attr(name, value);
    }
  }

  const stops = svg.append('g').attr('data-layer', 'stops');
  const seen = new Set<string>();
  for (const stop of map.stops) {
    const p = project(stop);
    if (!p) continue;
    const key = `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
    const pin = stops.append('g').attr('transform', `translate(${p[0]},${p[1]})`);
    pin.append('circle').attr('r', 6).attr('fill', routeColor).attr('fill-opacity', 0.35);
    pin.append('circle').attr('r', 3).attr('fill', EXPORT_THEME.stop);
    // Una ciudad repetida (RN-26) se rotula una sola vez.
    if (seen.has(key)) continue;
    seen.add(key);
    pin
      .append('text')
      .attr('x', 7)
      .attr('y', -6)
      .attr('font-size', 10)
      .attr('font-weight', 700)
      .attr('fill', EXPORT_THEME.text)
      .attr('stroke', EXPORT_THEME.textHalo)
      .attr('stroke-width', 2.5)
      .attr('paint-order', 'stroke')
      .text(stop.label);
  }

  svg
    .append('text')
    .attr('data-layer', 'watermark')
    .attr('x', 18)
    .attr('y', MAP_HEIGHT - 14)
    .attr('font-size', 12)
    .attr('font-weight', 700)
    .attr('fill', EXPORT_THEME.text)
    .text(watermarkText(map.stats));

  return svg.node()!;
}

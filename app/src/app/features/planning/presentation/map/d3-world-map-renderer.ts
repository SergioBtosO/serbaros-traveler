import {
  geoDistance,
  geoGraticule10,
  geoMercator,
  geoNaturalEarth1,
  geoOrthographic,
  geoPath,
  type GeoPath,
  type GeoPermissibleObjects,
  type GeoProjection,
} from 'd3-geo';
import { select, type Selection } from 'd3-selection';
import 'd3-transition';
import {
  zoom as d3Zoom,
  zoomIdentity,
  type D3ZoomEvent,
  type ZoomBehavior,
  type ZoomTransform,
} from 'd3-zoom';
import {
  MAP_ZOOM_MAX,
  MAP_ZOOM_MIN,
  DEFAULT_MAP_ROUTE_STYLE,
  type MapLeg,
  type MapOrigin,
  type MapProjection,
  type MapRouteStyle,
  type MapStop,
  type MapViewModel,
} from './map-view-model';
import { LABEL_GAP, placeLabels, type LabelCandidate } from './map-label-layout';
import { dashArray, legGeometry, type LegGeometry } from './route-geometry';
import { TRANSPORT_GLYPHS } from './transport-glyphs';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { CountryShape } from './world-atlas';
import type { WorldMapCallbacks, WorldMapRenderer } from './world-map-renderer';

export interface D3WorldMapRendererOptions {
  /** Duración de las transiciones de zoom en ms. 0 las desactiva (movimiento reducido y tests). */
  readonly animationMs?: number;
}

type Svg = Selection<SVGSVGElement, unknown, null, undefined>;
type Layer = Selection<SVGGElement, unknown, null, undefined>;
type StopPin = Selection<SVGGElement, MapStop, SVGGElement, unknown>;
/** Pin visible con su punto proyectado (sin el zoom de las planas). */
interface VisiblePin {
  readonly datum: MapOrigin | MapStop;
  readonly node: SVGGElement;
  readonly point: [number, number];
}
/** Tramo con su geometría ya calculada para la proyección y el zoom actuales. */
interface DrawnLeg {
  readonly leg: MapLeg;
  readonly geometry: LegGeometry;
}

/** El globo no pasa de ±75° de latitud al girarlo (legacy l. 6109). */
const GLOBE_LATITUDE_LIMIT = 75;
/** Grados de giro del globo por píxel arrastrado, relativo a la escala (legacy `60 / scale`, l. 6105). */
const GLOBE_DRAG_DEGREES = 60;
/**
 * Los pines, flechas e insignias crecen poco al acercar: `k^0,12` en pantalla (×1,3 a ×10, ×2 a ×300).
 * El legacy los hace crecer más (`pinScale = 1 / k^0.65`, l. 6194), y así dos paradas cercanas se
 * seguían pisando con el zoom al máximo.
 */
const PIN_ZOOM_EXPONENT = 0.88;
/** Margen en píxeles para que un toque con un leve movimiento cuente como clic en un país. */
const CLICK_DISTANCE = 4;
/** Zoom al centrar una parada en las proyecciones planas (legacy `focusCity`, l. 6806). */
const FOCUS_ZOOM = 5.5;
/** Radio de un pin de parada y medio ancho del de origen, en px del dibujo, para colocar los nombres. */
const STOP_PIN_RADIUS = 9.5;
const ORIGIN_PIN_RADIUS = 16;
/** Medidas aproximadas del nombre (10 px, seminegrita): ancho por letra y alto de la línea. */
const LABEL_CHAR_WIDTH = 6.2;
const LABEL_HEIGHT = 12;
/** Lado del icono del transporte dentro de la insignia, en px del dibujo (lucide es de 24). */
const BADGE_ICON_SIZE = 8;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Arrastre con ratón, puntero o dedo (no rueda ni pellizco, que cambian la escala). */
const isDrag = (event: unknown): boolean =>
  event instanceof Event && /^(mouse|pointer|touch)move$/.test(event.type);

/**
 * Motor del mapa con D3 y world-atlas 110m (ADR-004, D-10). Paridad con `initD3Map`,
 * `setupProjection` y los controles del legacy (l. 6089–6160 y 11687–11716):
 * - tres proyecciones con su escala y centro;
 * - zoom con rueda, pellizco y botones;
 * - en las proyecciones planas, el arrastre desplaza el mapa;
 * - en el globo, el arrastre lo gira y el zoom cambia la escala de la proyección.
 *
 * Diferencias con el legacy:
 * - el giro del globo usa el desplazamiento del zoom en lugar de `movementX`, que no existe en los
 *   eventos táctiles: así el globo también gira con el dedo;
 * - los bordes no engordan al acercar (`vector-effect` en la hoja de estilos);
 * - el zoom llega a ×300 en lugar de ×18 (`MAP_ZOOM_MAX`) y los pines crecen menos al acercar;
 * - el centro de Natural Earth no se desplaza en móvil: el panel inferior del legacy no existe aquí.
 */
export class D3WorldMapRenderer implements WorldMapRenderer {
  private readonly animationMs: number;
  private svg: Svg | null = null;
  private layers: readonly Layer[] = [];
  private countries: Layer | null = null;
  private routesLayer: Layer | null = null;
  private legs: readonly MapLeg[] = [];
  private routeStyle: MapRouteStyle = DEFAULT_MAP_ROUTE_STYLE;
  private stopsLayer: Layer | null = null;
  private stops: readonly MapStop[] = [];
  private origins: readonly MapOrigin[] = [];
  private selectedPinId: string | null = null;
  private zoom: ZoomBehavior<SVGSVGElement, unknown> | null = null;
  private callbacks: WorldMapCallbacks | null = null;
  private destroyed = false;

  private width = 1;
  private height = 1;
  private projectionName: MapProjection = 'naturalEarth';
  private projection: GeoProjection = geoNaturalEarth1();
  private path: GeoPath<unknown, GeoPermissibleObjects> = geoPath(this.projection);
  private baseScale = 1;
  /** Puntos del último encuadre automático; se vuelve a encuadrar al cambiar de tamaño si nadie movió el mapa. */
  private fitPoints: readonly { readonly lat: number; readonly lon: number }[] | null = null;
  private transform: ZoomTransform = zoomIdentity;
  private rotation: [number, number] = [0, 0];
  private painted: ReadonlyMap<string, string> = new Map();

  constructor(options: D3WorldMapRendererOptions = {}) {
    this.animationMs = Math.max(0, options.animationMs ?? 300);
  }

  mount(
    element: SVGSVGElement,
    countries: readonly CountryShape[],
    callbacks: WorldMapCallbacks,
  ): void {
    if (this.svg || this.destroyed) return;
    this.callbacks = callbacks;
    const svg = select(element);
    this.svg = svg;

    const layer = (name: string) => svg.append('g').attr('class', `tr-map-${name}`);
    const sphere = layer('sphere');
    const graticule = layer('graticule');
    const countryLayer = layer('countries');
    this.layers = [sphere, graticule, countryLayer];
    this.countries = countryLayer;
    this.routesLayer = layer('routes');
    this.stopsLayer = layer('stops');

    sphere.append('path').datum({ type: 'Sphere' } as GeoPermissibleObjects);
    graticule.append('path').datum(geoGraticule10());
    countryLayer
      .selectAll<SVGPathElement, CountryShape>('path')
      .data(countries, (d) => d.key)
      .join('path')
      .attr('class', 'tr-map-country')
      .attr('data-country', (d) => d.key)
      .on('click', (event: MouseEvent, d) => {
        event.stopPropagation();
        this.selectPin(null);
        this.callbacks?.countryClicked(d.key);
      })
      .on('pointerenter pointermove', (event: PointerEvent, d) => this.hover(event, d.key))
      .on('pointerleave', () => this.callbacks?.countryHovered(null));

    svg.on('click', () => this.selectPin(null));

    this.zoom = d3Zoom<SVGSVGElement, unknown>()
      .scaleExtent([MAP_ZOOM_MIN, MAP_ZOOM_MAX])
      .clickDistance(CLICK_DISTANCE)
      // Extensión explícita: la de D3 lee `width.baseVal`, que depende del navegador.
      .extent(() => [
        [0, 0],
        [this.width, this.height],
      ])
      .on('zoom', (event: D3ZoomEvent<SVGSVGElement, unknown>) => this.onZoom(event))
      .on('end', () => this.emitViewport());
    svg.call(this.zoom);

    this.setupProjection();
    this.applyFills();
  }

  render(model: MapViewModel): void {
    if (!this.svg || !this.zoom || this.destroyed) return;
    if (model.projection !== this.projectionName) {
      this.projectionName = model.projection;
      this.svg.interrupt();
      this.setupProjection();
      // Como el legacy (l. 11713): cambiar de proyección vuelve a zoom 1.
      this.svg.call(this.zoom.transform, zoomIdentity);
    }
    if (model.paintedCountries !== this.painted) {
      this.painted = model.paintedCountries;
      this.applyFills();
    }
    if (model.stops !== this.stops) {
      this.stops = model.stops;
      this.drawStops();
    }
    if (model.origins !== this.origins) {
      this.origins = model.origins;
      this.drawOrigins();
      this.drawRoutes();
    }
    if (model.legs !== this.legs || model.routeStyle !== this.routeStyle) {
      this.legs = model.legs;
      this.routeStyle = model.routeStyle;
      this.drawRoutes();
    }
  }

  resize(width: number, height: number): void {
    if (!this.svg || this.destroyed) return;
    this.width = Math.max(1, Math.round(width));
    this.height = Math.max(1, Math.round(height));
    this.svg
      .attr('width', this.width)
      .attr('height', this.height)
      .attr('viewBox', `0 0 ${this.width} ${this.height}`);
    this.setupProjection();
    if (this.fitPoints) this.fitBounds(this.fitPoints, false);
  }

  zoomBy(factor: number): void {
    if (!this.svg || !this.zoom || this.destroyed) return;
    this.fitPoints = null;
    if (this.animationMs > 0)
      this.svg.transition().duration(this.animationMs).call(this.zoom.scaleBy, factor);
    else this.svg.call(this.zoom.scaleBy, factor);
  }

  /**
   * Vuelve a zoom 1 y endereza el globo. Con animación, el giro vuelve a [0, 0] al mismo ritmo que el
   * zoom: la interpolación se registra antes que la del zoom, así cada fotograma ya lleva su giro.
   */
  resetView(): void {
    if (!this.svg || !this.zoom || this.destroyed) return;
    this.fitPoints = null;
    if (this.animationMs <= 0) {
      this.rotation = [0, 0];
      this.svg.call(this.zoom.transform, zoomIdentity);
      return;
    }
    const [lambda, phi] = this.rotation;
    this.svg
      .transition()
      .duration(this.animationMs * (5 / 3))
      .tween('rotation', () => (t: number) => {
        this.rotation = [lambda * (1 - t), phi * (1 - t)];
      })
      .call(this.zoom.transform, zoomIdentity);
  }

  /**
   * Centra el mapa en un punto (legacy `focusCity`, l. 6788): en el globo lo gira hasta ponerlo
   * delante; en las planas acerca a ×5,5 con el punto en el centro.
   */
  focusOn(point: { readonly lat: number; readonly lon: number }): void {
    if (!this.svg || !this.zoom || this.destroyed) return;
    this.fitPoints = null;
    const duration = this.animationMs * (5 / 2);
    if (this.projectionName === 'orthographic') {
      const target: [number, number] = [
        -point.lon,
        clamp(-point.lat, -GLOBE_LATITUDE_LIMIT, GLOBE_LATITUDE_LIMIT),
      ];
      if (this.animationMs <= 0) {
        this.rotation = target;
        this.refresh(true);
        this.emitViewport();
        return;
      }
      const from = this.rotation;
      // El giro más corto en longitud.
      const delta = ((((target[0] - from[0]) % 360) + 540) % 360) - 180;
      this.svg
        .transition()
        .duration(duration)
        .tween('rotation', () => (t: number) => {
          this.rotation = [from[0] + delta * t, from[1] + (target[1] - from[1]) * t];
          this.refresh(true);
        })
        .on('end', () => this.emitViewport());
      return;
    }
    const projected = this.projection([point.lon, point.lat]);
    if (!projected) return;
    const k = clamp(FOCUS_ZOOM, MAP_ZOOM_MIN, MAP_ZOOM_MAX);
    const transform = zoomIdentity
      .translate(this.width / 2 - k * projected[0], this.height / 2 - k * projected[1])
      .scale(k);
    if (this.animationMs <= 0) this.svg.call(this.zoom.transform, transform);
    else this.svg.transition().duration(duration).call(this.zoom.transform, transform);
  }

  /** Encuadra la vista sobre los puntos visibles (solo paradas o paradas + orígenes). */
  fitBounds(
    points: readonly { readonly lat: number; readonly lon: number }[],
    animate = true,
  ): void {
    if (!this.svg || !this.zoom || this.destroyed) return;
    this.fitPoints = points;
    if (points.length === 0) {
      this.resetView();
      return;
    }
    if (points.length === 1) {
      this.focusOn(points[0]!);
      return;
    }
    if (this.projectionName === 'orthographic') {
      const avgLon = points.reduce((s, p) => s + p.lon, 0) / points.length;
      const avgLat = points.reduce((s, p) => s + p.lat, 0) / points.length;
      this.focusOn({ lat: avgLat, lon: avgLon });
      return;
    }
    const projected = points
      .map((p) => this.projection([p.lon, p.lat]))
      .filter((pt): pt is [number, number] => pt !== null);
    if (projected.length === 0) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of projected) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const dx = Math.max(12, maxX - minX);
    const dy = Math.max(12, maxY - minY);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const k = clamp(0.72 / Math.max(dx / this.width, dy / this.height), MAP_ZOOM_MIN, 8);
    // El mapa empieza arriba: si el borde norte del mundo quedaría por debajo del borde superior,
    // se sube todo (las paradas siguen dentro; lo que sobra queda abajo, bajo el panel).
    const [[, worldTop]] = this.path.bounds({ type: 'Sphere' });
    const ty = Math.min(this.height / 2 - k * cy, -k * worldTop);
    const transform = zoomIdentity.translate(this.width / 2 - k * cx, ty).scale(k);
    if (this.animationMs <= 0 || !animate) {
      this.svg.interrupt();
      this.svg.call(this.zoom.transform, transform);
    } else this.svg.transition().duration(this.animationMs).call(this.zoom.transform, transform);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    const svg = this.svg;
    if (svg) {
      svg.interrupt();
      svg.on('.zoom', null);
      svg.on('click', null);
      this.countries?.selectAll('path').on('click pointerenter pointermove pointerleave', null);
      this.stopsLayer?.selectAll('g').on('pointerenter pointermove pointerleave', null);
      this.stopsLayer
        ?.selectAll('g.tr-map-origin')
        .on('pointerenter pointermove pointerleave', null);
      this.routesLayer?.selectAll('circle').on('pointerenter pointermove pointerleave', null);
      this.routesLayer?.remove();
      for (const layer of this.layers) layer.remove();
      this.stopsLayer?.remove();
      // d3-zoom guarda la transformación en el propio nodo.
      delete (svg.node() as { __zoom?: unknown } | null)?.__zoom;
    }
    this.svg = null;
    this.zoom = null;
    this.layers = [];
    this.countries = null;
    this.stopsLayer = null;
    this.routesLayer = null;
    this.callbacks = null;
  }

  /** Tooltip con ratón o lápiz (legacy `handleMouseEnter`/`handleMouseMove`, l. 7002). */
  private hover(
    event: PointerEvent,
    key: string,
    target: 'country' | 'stop' | 'leg' = 'country',
  ): void {
    if (!this.svg || event.pointerType === 'touch') return;
    const box = (this.svg.node() as SVGSVGElement).getBoundingClientRect();
    const hover = { key, x: event.clientX - box.left, y: event.clientY - box.top };
    if (target === 'stop') this.callbacks?.stopHovered(hover);
    else if (target === 'leg') this.callbacks?.legHovered(hover);
    else this.callbacks?.countryHovered(hover);
  }

  /**
   * Líneas de ruta (legacy `renderCitiesAndRoutes`, parte 1, l. 6190–6425): un trazado por tramo, una
   * flecha de dirección y una insignia con el color del transporte en el centro. Se calculan en las
   * coordenadas de la proyección; en las planas la capa lleva el zoom y el grosor no escala
   * (`vector-effect`).
   */
  private drawRoutes(): void {
    const layer = this.routesLayer;
    if (!layer) return;
    const style = this.routeStyle;
    const globe = this.projectionName === 'orthographic';
    const ctx = {
      project: (p: [number, number]) => this.projection(p),
      path: this.path,
      globe,
      center: [-this.rotation[0], -this.rotation[1]] as [number, number],
    };
    const drawn: DrawnLeg[] = this.legs.flatMap((leg) => {
      const geometry = legGeometry(leg, style, ctx);
      return geometry ? [{ leg, geometry }] : [];
    });
    const dash = dashArray(style);
    layer
      .selectAll<SVGPathElement, DrawnLeg>('path.tr-map-route')
      .data(drawn, (d) => d.leg.id)
      .join('path')
      .attr('class', 'tr-map-route')
      .classed('is-animated', style.dashStyle === 'animated')
      .attr('data-leg', (d) => d.leg.id)
      .attr('d', (d) => d.geometry.d)
      .attr('stroke-dasharray', dash)
      .style('stroke', (d) => d.leg.color)
      .style('stroke-width', `${style.width}px`)
      .style('stroke-opacity', style.opacity);

    const placed = (d: DrawnLeg, point: 'arrow' | 'mid') =>
      point === 'arrow' ? Number.isFinite(d.geometry.arrow.x) : Number.isFinite(d.geometry.mid[0]);
    layer
      .selectAll<SVGPathElement, DrawnLeg>('path.tr-map-route-arrow')
      .data(style.showArrows ? drawn.filter((d) => placed(d, 'arrow')) : [], (d) => d.leg.id)
      .join('path')
      .attr('class', 'tr-map-route-arrow')
      .attr('d', 'M-4.2,-3.2L4.5,0L-4.2,3.2L-2.2,0Z')
      .style('fill', (d) => d.leg.color)
      .style('fill-opacity', Math.min(1, style.opacity + 0.1));
    layer
      .selectAll<SVGGElement, DrawnLeg>('g.tr-map-route-badge')
      .data(
        drawn.filter((d) => placed(d, 'mid')),
        (d) => d.leg.id,
      )
      .join((enter) => {
        const badge = enter
          .append('g')
          .attr('class', 'tr-map-route-badge')
          .on('pointerenter pointermove', (event: PointerEvent, d) =>
            this.hover(event, d.leg.id, 'leg'),
          )
          .on('pointerleave', () => this.callbacks?.legHovered(null));
        badge.append('circle').attr('class', 'tr-map-route-badge-bg').attr('r', 7);
        const scale = BADGE_ICON_SIZE / 24;
        badge
          .append('g')
          .attr('class', 'tr-map-route-badge-icon')
          .attr('transform', `scale(${scale}) translate(-12,-12)`);
        return badge;
      })
      .attr('data-leg-badge', (d) => d.leg.id)
      .attr('data-transport', (d) => d.leg.transport)
      .call((badge) => {
        badge.select('.tr-map-route-badge-bg').style('stroke', (d) => d.leg.transportColor);
        badge.select('.tr-map-route-badge-icon').style('stroke', (d) => d.leg.transportColor);
      })
      .each((d, i, nodes) => this.drawBadgeIcon(nodes[i]!, d.leg.transport));
    // Líneas punteadas de los orígenes al sitio donde se unen y desde donde regresan.
    const originLines: { id: string; from: [number, number]; to: [number, number] }[] = [];
    for (const o of this.origins) {
      if (o.joinsAt) {
        originLines.push({
          id: `${o.id}:join`,
          from: [o.lon, o.lat],
          to: [o.joinsAt.lon, o.joinsAt.lat],
        });
      }
      if (
        o.returnsFrom &&
        (!o.joinsAt ||
          Math.abs(o.returnsFrom.lat - o.joinsAt.lat) > 0.001 ||
          Math.abs(o.returnsFrom.lon - o.joinsAt.lon) > 0.001)
      ) {
        originLines.push({
          id: `${o.id}:return`,
          from: [o.returnsFrom.lon, o.returnsFrom.lat],
          to: [o.lon, o.lat],
        });
      }
    }
    layer
      .selectAll<SVGPathElement, { id: string; from: [number, number]; to: [number, number] }>(
        'path.tr-map-origin-line',
      )
      .data(originLines, (d) => d.id)
      .join('path')
      .attr('class', 'tr-map-origin-line')
      .attr('data-origin-line', (d) => d.id)
      .attr(
        'd',
        (d) =>
          this.path({
            type: 'LineString',
            coordinates: [d.from, d.to],
          }) ?? '',
      );
    this.positionRouteMarks();
  }

  /** Marcadores compactos de origen puro (que no son paradas de la ruta), en amarillo/ámbar. */
  private drawOrigins(): void {
    if (!this.stopsLayer) return;
    const pureOrigins = this.origins.filter(
      (o) =>
        !this.stops.some((s) => Math.abs(s.lat - o.lat) < 0.02 && Math.abs(s.lon - o.lon) < 0.02),
    );
    this.stopsLayer
      .selectAll<SVGGElement, MapOrigin>('g.tr-map-origin')
      .data(pureOrigins, (d) => d.id)
      .join((enter) => {
        const pin = enter
          .append('g')
          .attr('class', 'tr-map-origin')
          .on('pointerenter pointermove', (event: PointerEvent, d) =>
            this.hover(event, d.id, 'stop'),
          )
          .on('pointerleave', () => this.callbacks?.stopHovered(null))
          .on('click', (event: MouseEvent, d) => {
            event.stopPropagation();
            this.selectPin(d.id);
            const node = this.svg?.node();
            const rect = node?.getBoundingClientRect();
            const x = rect ? event.clientX - rect.left : 0;
            const y = rect ? event.clientY - rect.top : 0;
            this.callbacks?.originClicked?.({ key: d.id, x, y });
          });
        pin
          .append('rect')
          .attr('class', 'tr-map-origin-bg')
          .attr('x', -16)
          .attr('y', -10)
          .attr('width', 32)
          .attr('height', 20)
          .attr('rx', 10);
        pin
          .append('path')
          .attr('class', 'tr-map-origin-glyph')
          .attr('transform', 'translate(-6, 0) scale(0.38)')
          .attr('d', 'M0 -10.5 L-10.5 -1.5 H-7.5 V9.5 H-2.5 V3.5 H2.5 V9.5 H7.5 V-1.5 H10.5 Z');
        pin
          .append('text')
          .attr('class', 'tr-map-origin-count')
          .attr('x', 5)
          .attr('y', 3.5)
          .attr('text-anchor', 'middle');
        pin
          .append('text')
          .attr('class', 'tr-map-stop-label')
          .attr('y', -14)
          .attr('text-anchor', 'middle');
        return pin;
      })
      .attr('data-origin', (d) => d.id)
      .classed('is-selected', (d) => this.selectedPinId === d.id)
      .call((pin) => {
        pin.select('.tr-map-origin-count').text((d) => String(d.count ?? 1));
        pin.select('.tr-map-stop-label').text((d) => d.label);
      });
    this.positionStops();
  }

  /** Flechas e insignias crecen poco al acercar, como los pines. */
  private positionRouteMarks(): void {
    const layer = this.routesLayer;
    if (!layer) return;
    const globe = this.projectionName === 'orthographic';
    const k = this.transform.k;
    const scale = globe ? Math.pow(k, 1 - PIN_ZOOM_EXPONENT) : Math.pow(k, -PIN_ZOOM_EXPONENT);
    layer.attr('transform', globe ? null : this.transform.toString());
    layer
      .selectAll<SVGPathElement, DrawnLeg>('path.tr-map-route-arrow')
      .attr(
        'transform',
        (d) =>
          `translate(${d.geometry.arrow.x},${d.geometry.arrow.y}) rotate(${d.geometry.arrow.angle}) scale(${scale})`,
      );
    layer
      .selectAll<SVGGElement, DrawnLeg>('g.tr-map-route-badge')
      .attr(
        'transform',
        (d) => `translate(${d.geometry.mid[0]},${d.geometry.mid[1]}) scale(${scale})`,
      );
  }

  /**
   * Icono del medio dentro de la insignia (P14). Solo se rehace si cambia el medio; los elementos se
   * crean con D3 a partir de la geometría del icono, sin `innerHTML` (DR-12).
   */
  private drawBadgeIcon(badge: SVGGElement, mode: TransportMode): void {
    const icon = select(badge).select<SVGGElement>('.tr-map-route-badge-icon');
    if (icon.attr('data-mode') === mode) return;
    icon.attr('data-mode', mode).selectAll('*').remove();
    for (const glyph of TRANSPORT_GLYPHS[mode]) {
      const shape = icon.append(glyph.tag);
      for (const [name, value] of Object.entries(glyph.attrs)) shape.attr(name, value);
    }
  }

  /** Pines de las paradas (legacy `renderCitiesAndRoutes`, parte 2, l. 6427–6560). */
  private drawStops(): void {
    if (!this.stopsLayer) return;
    this.stopsLayer
      .selectAll<SVGGElement, MapStop>('g.tr-map-stop')
      .data(this.stops, (d) => d.id)
      .join((enter) => {
        const pin = enter
          .append('g')
          .attr('class', 'tr-map-stop')
          .on('pointerenter pointermove', (event: PointerEvent, d) =>
            this.hover(event, d.id, 'stop'),
          )
          .on('pointerleave', () => this.callbacks?.stopHovered(null))
          // P14: tocar un pin centra el mapa en él (legacy `focusCity`, l. 6477).
          .on('click', (event: MouseEvent, d) => {
            event.stopPropagation();
            this.selectPin(d.id);
            this.focusOn({ lat: d.lat, lon: d.lon });
          });
        pin.append('circle').attr('class', 'tr-map-stop-halo').attr('r', 8);
        pin.append('circle').attr('class', 'tr-map-stop-ring').attr('r', 6.5);
        pin.append('circle').attr('class', 'tr-map-stop-core').attr('r', 5.5);
        pin
          .append('path')
          .attr('class', 'tr-map-stop-end-half')
          .attr('d', 'M 0 -5.5 A 5.5 5.5 0 0 1 0 5.5 Z');
        pin.append('circle').attr('class', 'tr-map-stop-house-bg').attr('r', 9.5);
        pin
          .append('path')
          .attr('class', 'tr-map-stop-house-left')
          .attr('transform', 'scale(0.52)')
          .attr('d', 'M 0 -10.5 L -10.5 -1.5 H -7.5 V 9.5 H -2.5 V 3.5 H 0 Z');
        pin
          .append('path')
          .attr('class', 'tr-map-stop-house-right')
          .attr('transform', 'scale(0.52)')
          .attr('d', 'M 0 -10.5 L 10.5 -1.5 H 7.5 V 9.5 H 2.5 V 3.5 H 0 Z');
        pin.append('text').attr('class', 'tr-map-stop-label').attr('x', 11).attr('y', 3.5);
        return pin;
      })
      .attr('data-stop', (d) => d.id)
      .classed('is-repeated', (d) => d.repeated)
      .classed('is-origin', (d) => Boolean(d.isOrigin))
      .classed('is-dual-end', (d) => Boolean(d.endColor))
      .call((pin: StopPin) => {
        pin.select('.tr-map-stop-halo').style('fill', (d) => d.color);
        pin.select('.tr-map-stop-core').style('fill', (d) => d.color);
        pin.select('.tr-map-stop-end-half').style('fill', (d) => d.endColor ?? d.color);
        pin.select('.tr-map-stop-house-left').style('fill', (d) => d.color);
        pin.select('.tr-map-stop-house-right').style('fill', (d) => d.endColor ?? d.color);
        pin.select('.tr-map-stop-label').text((d) => d.label);
      });
    this.drawOrigins();
    this.positionStops();
  }

  private selectPin(pinId: string | null): void {
    this.selectedPinId = pinId;
    this.stopsLayer
      ?.selectAll<SVGGElement, MapOrigin | MapStop>('g.tr-map-stop, g.tr-map-origin')
      .classed('is-selected', (d) => d.id === pinId);
    // El nombre del pin seleccionado tiene prioridad: se recolocan todos.
    this.positionStops();
  }

  /**
   * Coloca los pines. En las planas la capa ya lleva el zoom, así que cada pin se encoge para crecer
   * mucho menos que el mapa; en el globo se ocultan los que quedan detrás (legacy `isPointVisibleOnGlobe`,
   * l. 6171).
   */
  private positionStops(): void {
    if (!this.stopsLayer) return;
    const globe = this.projectionName === 'orthographic';
    const k = this.transform.k;
    const pinScale = globe ? Math.pow(k, 1 - PIN_ZOOM_EXPONENT) : Math.pow(k, -PIN_ZOOM_EXPONENT);
    const center: [number, number] = [-this.rotation[0], -this.rotation[1]];
    const visible: VisiblePin[] = [];
    this.stopsLayer.classed('is-zoomed', k >= 2.2);
    this.stopsLayer.attr('transform', globe ? null : this.transform.toString());
    this.stopsLayer
      .selectAll<SVGGElement, MapOrigin | MapStop>('g.tr-map-stop, g.tr-map-origin')
      .each((d, i, nodes) => {
        const pin = select(nodes[i]);
        const point = this.projection([d.lon, d.lat]);
        const hidden = !point || (globe && geoDistance([d.lon, d.lat], center) > Math.PI / 2);
        pin.attr('display', hidden ? 'none' : null);
        if (point && !hidden) {
          pin.attr('transform', `translate(${point[0]},${point[1]}) scale(${pinScale})`);
          visible.push({ datum: d, node: nodes[i], point: [point[0], point[1]] });
        }
      });
    this.placeStopLabels(visible, globe ? pinScale : pinScale * k);
  }

  /**
   * Pone el nombre de cada pin a un lado libre, sin pisar otros pines ni otros nombres; si no cabe,
   * lo oculta hasta que se acerque más o se seleccione el pin (`map-label-layout.ts`).
   */
  private placeStopLabels(visible: readonly VisiblePin[], screenScale: number): void {
    const toScreen = (point: [number, number]): [number, number] =>
      this.projectionName === 'orthographic' ? point : this.transform.apply(point);
    const candidates: LabelCandidate[] = visible.map(({ datum, node, point }) => {
      const [x, y] = toScreen(point);
      const radius = node.classList.contains('tr-map-origin') ? ORIGIN_PIN_RADIUS : STOP_PIN_RADIUS;
      return {
        id: datum.id,
        x,
        y,
        radius: radius * screenScale,
        width: datum.label.length * LABEL_CHAR_WIDTH * screenScale,
        height: LABEL_HEIGHT * screenScale,
      };
    });
    const sides = placeLabels(candidates, this.selectedPinId);
    for (const { datum, node } of visible) {
      const side = sides.get(datum.id) ?? null;
      const radius = node.classList.contains('tr-map-origin') ? ORIGIN_PIN_RADIUS : STOP_PIN_RADIUS;
      const offset = radius + LABEL_GAP;
      const [x, y, anchor] =
        side === 'left'
          ? [-offset, 3.5, 'end']
          : side === 'top'
            ? [0, -offset - 2.5, 'middle']
            : side === 'bottom'
              ? [0, offset + 9, 'middle']
              : [offset, 3.5, 'start'];
      select(node)
        .classed('is-label-hidden', side === null)
        .select('.tr-map-stop-label')
        .attr('data-side', side)
        .attr('x', x)
        .attr('y', y)
        .attr('text-anchor', anchor);
    }
  }

  private onZoom(event: D3ZoomEvent<SVGSVGElement, unknown>): void {
    if (event.sourceEvent) this.fitPoints = null; // el usuario movió el mapa: se respeta su vista
    const next = event.transform;
    if (
      this.projectionName === 'orthographic' &&
      next.k === this.transform.k &&
      isDrag(event.sourceEvent)
    ) {
      const degreesPerPixel = GLOBE_DRAG_DEGREES / this.projection.scale();
      this.rotation = [
        this.rotation[0] + (next.x - this.transform.x) * degreesPerPixel,
        clamp(
          this.rotation[1] - (next.y - this.transform.y) * degreesPerPixel,
          -GLOBE_LATITUDE_LIMIT,
          GLOBE_LATITUDE_LIMIT,
        ),
      ];
    }
    this.transform = next;
    // En las planas basta con la transformación de las capas: los trazados no cambian (S04, m1).
    this.refresh(this.projectionName === 'orthographic');
  }

  /** Proyección, escala base y centro según el tamaño (legacy `setupProjection`, l. 6133). */
  private setupProjection(): void {
    const { width: w, height: h } = this;
    let projection: GeoProjection;
    if (this.projectionName === 'mercator') {
      projection = geoMercator().translate([w / 2, h / 1.75]);
      this.baseScale = Math.min(w, h) / 5.5;
    } else if (this.projectionName === 'orthographic') {
      projection = geoOrthographic()
        .translate([w / 2, h / 2])
        .clipAngle(90);
      this.baseScale = Math.min(w, h) / 2.3;
    } else {
      projection = geoNaturalEarth1().translate([w / 2, h / 2]);
      this.baseScale = Math.min(w / 5.1, h / 2.65);
    }
    projection.scale(this.baseScale);
    this.projection = projection;
    this.path = geoPath(projection);
    this.refresh(true);
  }

  /**
   * Aplica la transformación del zoom. En las proyecciones planas se traslada y escala el dibujo; en
   * el globo se cambian la escala y la rotación de la proyección y se recalculan los trazados.
   * `redrawPaths` recalcula los `d`: hace falta al cambiar de proyección o de tamaño y en cada paso
   * del globo, pero no al hacer zoom o desplazar las planas (177 países por fotograma, S04 m1).
   */
  private refresh(redrawPaths: boolean): void {
    if (!this.svg) return;
    if (this.projectionName === 'orthographic') {
      this.projection.scale(this.baseScale * this.transform.k).rotate(this.rotation);
      for (const layer of this.layers) layer.attr('transform', null);
    } else {
      const transform = this.transform.toString();
      for (const layer of this.layers) layer.attr('transform', transform);
    }
    this.positionStops();
    // En el globo los tramos cambian con cada giro; en las planas basta con mover flechas e insignias.
    if (redrawPaths || this.projectionName === 'orthographic') this.drawRoutes();
    else this.positionRouteMarks();
    if (!redrawPaths) return;
    for (const layer of this.layers)
      layer
        .selectAll<SVGPathElement, GeoPermissibleObjects>('path')
        .attr('d', (d) => this.path(this.geometryOf(d)));
  }

  private geometryOf(datum: GeoPermissibleObjects | CountryShape): GeoPermissibleObjects {
    return 'feature' in datum && 'key' in datum ? datum.feature : datum;
  }

  private applyFills(): void {
    const painted = this.painted;
    this.countries
      ?.selectAll<SVGPathElement, CountryShape>('path')
      .classed('is-painted', (d) => painted.has(d.key))
      .style('fill', (d) => painted.get(d.key) ?? null);
  }

  private emitViewport(): void {
    if (!this.callbacks) return;
    const globe = this.projectionName === 'orthographic';
    this.callbacks.viewportChanged({
      zoom: this.transform.k,
      rotation: globe ? [this.rotation[0], this.rotation[1]] : [0, 0],
    });
  }
}

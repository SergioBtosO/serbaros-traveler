import { geoEquirectangular, geoPath } from 'd3-geo';
import { DEFAULT_MAP_ROUTE_STYLE, type MapLeg } from './map-view-model';
import { dashArray, legGeometry, type GeometryContext } from './route-geometry';

/** Proyección plana sencilla: 1° = 1 px alrededor de (0, 0). */
const projection = geoEquirectangular()
  .scale(180 / Math.PI)
  .translate([0, 0]);
const ctx: GeometryContext = {
  project: (p) => projection(p),
  path: geoPath(projection),
  globe: false,
  center: [0, 0],
};
const leg = (occurrence = 1): MapLeg => ({
  id: 'l',
  from: { lat: 0, lon: 0 },
  to: { lat: 0, lon: 100 },
  color: '#000',
  occurrence,
  transport: 'plane',
  transportColor: '#000',
  tooltip: { title: '', detail: '', color: null },
});

describe('route-geometry (TV1-028)', () => {
  it('recta: la flecha al 62 % del tramo, apuntando en su dirección', () => {
    const g = legGeometry(leg(), { ...DEFAULT_MAP_ROUTE_STYLE, curveStyle: 'straight' }, ctx)!;
    expect(g.d).toBe('M0,0L100,0');
    expect(g.mid).toEqual([50, 0]);
    expect(g.arrow).toEqual({ x: 62, y: 0, angle: 0 });
  });

  it('arco: se separa de la recta según la altura, y la vuelta sale más abierta', () => {
    const style = { ...DEFAULT_MAP_ROUTE_STYLE, curveStyle: 'arc' as const, curvature: 40 };
    const first = legGeometry(leg(1), style, ctx)!;
    const third = legGeometry(leg(3), style, ctx)!;
    expect(first.d).toMatch(/^M0,0Q50,/);
    // 100 px × 0,4 × 0,45 = 18 px de separación en el punto de control; el punto medio, la mitad.
    expect(Math.abs(first.mid[1])).toBeCloseTo(9, 5);
    expect(Math.abs(third.mid[1])).toBeGreaterThan(Math.abs(first.mid[1]));
    // Con altura 0 vuelve a ser una recta.
    expect(legGeometry(leg(), { ...style, curvature: 0 }, ctx)!.d).toBe('M0,0L100,0');
  });

  it('geodésica: usa el trazado esférico de la proyección', () => {
    const g = legGeometry(leg(), { ...DEFAULT_MAP_ROUTE_STYLE, curveStyle: 'geodesic' }, ctx)!;
    expect(g.d).toMatch(/^M/);
    expect(g.d).not.toMatch(/Q/);
    expect(Number.isFinite(g.arrow.x)).toBe(true);
  });

  it('guiones según el estilo y el grosor; la sólida no lleva', () => {
    const style = { ...DEFAULT_MAP_ROUTE_STYLE, width: 2 };
    expect(dashArray({ ...style, dashStyle: 'solid' })).toBeNull();
    expect(dashArray({ ...style, dashStyle: 'dotted' })).toBe('1.6 4.4');
    expect(dashArray({ ...style, dashStyle: 'dashed' })).toBe('7.6 4.8');
    expect(dashArray({ ...style, dashStyle: 'animated' })).toBe('6.4 4.2');
  });
});

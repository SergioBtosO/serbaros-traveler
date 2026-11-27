import type { Topology } from 'topojson-specification';
import { FIXTURE_COUNTRY_KEYS, WORLD_ATLAS_FIXTURE } from '../../testing/world-atlas.fixture';
import { worldMapRendererContract } from '../../testing/world-map-renderer.contract';
import { D3WorldMapRenderer } from './d3-world-map-renderer';
import { DEFAULT_MAP_ROUTE_STYLE } from './map-view-model';
import { toCountryShapes } from './world-atlas';

const SVG_NS = 'http://www.w3.org/2000/svg';
const countries = () => toCountryShapes(WORLD_ATLAS_FIXTURE as unknown as Topology);
const noCallbacks = {
  countryClicked: () => undefined,
  countryHovered: () => undefined,
  stopHovered: () => undefined,
  legHovered: () => undefined,
  viewportChanged: () => undefined,
};

worldMapRendererContract('D3', () => new D3WorldMapRenderer({ animationMs: 0 }), countries);

describe('toCountryShapes', () => {
  it('usa el id del atlas o, si falta, el nombre con _, y descarta los países sin nombre', () => {
    expect(countries().map((c) => c.key)).toEqual([...FIXTURE_COUNTRY_KEYS]);
    expect(countries().map((c) => c.nameEn)).toEqual(['Alpha', 'Beta', 'No Id Land']);
  });

  it('falla si el atlas no trae países', () => {
    expect(() => toCountryShapes({ type: 'Topology', arcs: [], objects: {} })).toThrow();
  });
});

describe('D3WorldMapRenderer', () => {
  it('dibuja el océano y la cuadrícula detrás de los países, y los pines encima', () => {
    const svg = document.createElementNS(SVG_NS, 'svg');
    const renderer = new D3WorldMapRenderer({ animationMs: 0 });
    renderer.mount(svg, countries(), noCallbacks);
    renderer.resize(800, 450);
    const layers = [...svg.children].map((g) => g.getAttribute('class'));
    expect(layers).toEqual([
      'tr-map-sphere',
      'tr-map-graticule',
      'tr-map-countries',
      'tr-map-routes',
      'tr-map-stops',
    ]);
    expect(svg.querySelector('.tr-map-sphere path')?.getAttribute('d')).toMatch(/^M/);
    expect(svg.getAttribute('viewBox')).toBe('0 0 800 450');
    renderer.destroy();
  });

  it('no se monta dos veces en el mismo motor', () => {
    const svg = document.createElementNS(SVG_NS, 'svg');
    const renderer = new D3WorldMapRenderer({ animationMs: 0 });
    renderer.mount(svg, countries(), noCallbacks);
    renderer.mount(svg, countries(), noCallbacks);
    expect(svg.querySelectorAll('[data-country]')).toHaveLength(3);
    renderer.destroy();
  });

  it('en las proyecciones planas el zoom transforma las capas; en el globo, no', () => {
    const svg = document.createElementNS(SVG_NS, 'svg');
    const renderer = new D3WorldMapRenderer({ animationMs: 0 });
    renderer.mount(svg, countries(), noCallbacks);
    renderer.resize(800, 450);
    renderer.zoomBy(2);
    expect(svg.querySelector('.tr-map-countries')?.getAttribute('transform')).toContain('scale(2)');
    renderer.render({
      projection: 'orthographic',
      paintedCountries: new Map(),
      stops: [],
      legs: [],
      routeStyle: DEFAULT_MAP_ROUTE_STYLE,
      origins: [],
    });
    renderer.zoomBy(2);
    expect(svg.querySelector('.tr-map-countries')?.hasAttribute('transform')).toBe(false);
    renderer.destroy();
  });

  it('m1 (S04): el zoom de las proyecciones planas no recalcula los trazados', () => {
    const svg = document.createElementNS(SVG_NS, 'svg');
    const renderer = new D3WorldMapRenderer({ animationMs: 0 });
    renderer.mount(svg, countries(), noCallbacks);
    renderer.resize(800, 450);
    const path = svg.querySelector('[data-country]')!;
    const setAttribute = vi.spyOn(path, 'setAttribute');
    renderer.zoomBy(2);
    renderer.resetView();
    expect(setAttribute).not.toHaveBeenCalledWith('d', expect.anything());
    renderer.render({
      projection: 'mercator',
      paintedCountries: new Map(),
      stops: [],
      legs: [],
      routeStyle: DEFAULT_MAP_ROUTE_STYLE,
      origins: [],
    });
    expect(setAttribute).toHaveBeenCalledWith('d', expect.anything());
    renderer.destroy();
  });

  it('m2 (S04): con animación, restablecer endereza el globo poco a poco y no de golpe', async () => {
    const svg = document.createElementNS(SVG_NS, 'svg');
    document.body.append(svg);
    const viewports: (readonly [number, number])[] = [];
    const renderer = new D3WorldMapRenderer({ animationMs: 30 });
    renderer.mount(svg, countries(), {
      ...noCallbacks,
      viewportChanged: (v) => viewports.push(v.rotation),
    });
    renderer.resize(800, 450);
    renderer.render({
      projection: 'orthographic',
      paintedCountries: new Map(),
      stops: [],
      legs: [],
      routeStyle: DEFAULT_MAP_ROUTE_STYLE,
      origins: [],
    });
    // Giro de partida sin arrastre real: el mismo estado que deja un arrastre del globo.
    (renderer as unknown as { rotation: [number, number] }).rotation = [40, 20];
    const country = svg.querySelector('[data-country]')!;
    renderer.zoomBy(1); // aplica el giro al dibujo
    await new Promise((resolve) => setTimeout(resolve, 100));
    const rotated = country.getAttribute('d');

    renderer.resetView();
    expect(country.getAttribute('d')).toBe(rotated);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(viewports.at(-1)).toEqual([0, 0]);
    expect(country.getAttribute('d')).not.toBe(rotated);
    renderer.destroy();
    svg.remove();
  });
});

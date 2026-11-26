import type { Topology } from 'topojson-specification';
import { FIXTURE_COUNTRY_KEYS, WORLD_ATLAS_FIXTURE } from '../../testing/world-atlas.fixture';
import { worldMapRendererContract } from '../../testing/world-map-renderer.contract';
import { D3WorldMapRenderer } from './d3-world-map-renderer';
import { toCountryShapes } from './world-atlas';

const SVG_NS = 'http://www.w3.org/2000/svg';
const countries = () => toCountryShapes(WORLD_ATLAS_FIXTURE as unknown as Topology);
const noCallbacks = { countryClicked: () => undefined, viewportChanged: () => undefined };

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
  it('dibuja el océano y la cuadrícula detrás de los países', () => {
    const svg = document.createElementNS(SVG_NS, 'svg');
    const renderer = new D3WorldMapRenderer({ animationMs: 0 });
    renderer.mount(svg, countries(), noCallbacks);
    renderer.resize(800, 450);
    const layers = [...svg.children].map((g) => g.getAttribute('class'));
    expect(layers).toEqual(['tr-map-sphere', 'tr-map-graticule', 'tr-map-countries']);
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
    renderer.render({ projection: 'orthographic', paintedCountries: new Map() });
    renderer.zoomBy(2);
    expect(svg.querySelector('.tr-map-countries')?.hasAttribute('transform')).toBe(false);
    renderer.destroy();
  });
});

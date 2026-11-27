import type { CountryShape } from '../presentation/map/world-atlas';
import type { CountryHover, MapViewModel, MapViewport } from '../presentation/map/map-view-model';
import type { WorldMapCallbacks, WorldMapRenderer } from '../presentation/map/world-map-renderer';

const SVG_NS = 'http://www.w3.org/2000/svg';

interface Harness {
  readonly renderer: WorldMapRenderer;
  readonly svg: SVGSVGElement;
  readonly clicked: string[];
  readonly hovers: (CountryHover | null)[];
  readonly viewports: MapViewport[];
  countryPath(key: string): SVGPathElement;
}

const model = (patch: Partial<MapViewModel> = {}): MapViewModel => ({
  projection: 'naturalEarth',
  paintedCountries: new Map(),
  ...patch,
});

/**
 * Batería de contrato de `WorldMapRenderer` (ADR-004): la pasa cualquier motor del mapa. Los
 * adaptadores marcan cada país con `data-country` y no animan cuando se les pide (tests).
 */
export function worldMapRendererContract(
  name: string,
  create: () => WorldMapRenderer,
  countries: () => readonly CountryShape[],
): void {
  describe(`WorldMapRenderer · contrato · ${name}`, () => {
    let harness: Harness;

    beforeEach(() => {
      const svg = document.createElementNS(SVG_NS, 'svg');
      document.body.append(svg);
      const clicked: string[] = [];
      const hovers: (CountryHover | null)[] = [];
      const viewports: MapViewport[] = [];
      const callbacks: WorldMapCallbacks = {
        countryClicked: (key) => clicked.push(key),
        countryHovered: (hover) => hovers.push(hover),
        viewportChanged: (viewport) => viewports.push(viewport),
      };
      const renderer = create();
      renderer.mount(svg, countries(), callbacks);
      renderer.resize(800, 450);
      renderer.render(model());
      harness = {
        renderer,
        svg,
        clicked,
        hovers,
        viewports,
        countryPath: (key) => {
          const path = svg.querySelector<SVGPathElement>(`[data-country="${key}"]`);
          if (!path) throw new Error(`Sin trazado para ${key}`);
          return path;
        },
      };
    });

    afterEach(() => {
      harness.renderer.destroy();
      harness.svg.remove();
    });

    const lastViewport = () => harness.viewports.at(-1);

    it('dibuja un trazado por país del atlas, con geometría', () => {
      expect(harness.svg.querySelectorAll('[data-country]')).toHaveLength(countries().length);
      for (const country of countries())
        expect(harness.countryPath(country.key).getAttribute('d')).toMatch(/^M/);
    });

    it('pinta los países del modelo con su color y quita el color al despintarlos', () => {
      const [first, second] = countries();
      harness.renderer.render(model({ paintedCountries: new Map([[first.key, '#10b981']]) }));
      expect(harness.countryPath(first.key).style.fill).toMatch(/#10b981|rgb\(16, 185, 129\)/);
      expect(harness.countryPath(second.key).style.fill).toBe('');

      harness.renderer.render(model({ paintedCountries: new Map() }));
      expect(harness.countryPath(first.key).style.fill).toBe('');
    });

    it('el clic en un país emite su clave', () => {
      const [first] = countries();
      harness
        .countryPath(first.key)
        .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      expect(harness.clicked).toEqual([first.key]);
    });

    it('con ratón emite el país bajo el puntero y `null` al salir; con el dedo, nada', () => {
      const [first] = countries();
      const path = harness.countryPath(first.key);
      const pointer = (type: string, pointerType: string) => {
        const event = new MouseEvent(type, { bubbles: true, clientX: 30, clientY: 40 });
        Object.defineProperty(event, 'pointerType', { value: pointerType });
        path.dispatchEvent(event);
      };
      pointer('pointerenter', 'touch');
      expect(harness.hovers).toEqual([]);
      pointer('pointermove', 'mouse');
      expect(harness.hovers.at(-1)?.key).toBe(first.key);
      expect(typeof harness.hovers.at(-1)?.x).toBe('number');
      pointer('pointerleave', 'mouse');
      expect(harness.hovers.at(-1)).toBeNull();
    });

    it('acerca y aleja dentro de los límites de 1 a 18', () => {
      harness.renderer.zoomBy(1.5);
      expect(lastViewport()?.zoom).toBeCloseTo(1.5);
      for (let i = 0; i < 20; i++) harness.renderer.zoomBy(1.5);
      expect(lastViewport()?.zoom).toBe(18);
      for (let i = 0; i < 30; i++) harness.renderer.zoomBy(1 / 1.5);
      expect(lastViewport()?.zoom).toBe(1);
    });

    it('cambiar de proyección cambia la geometría y vuelve a zoom 1', () => {
      const [first] = countries();
      harness.renderer.zoomBy(3);
      const before = harness.countryPath(first.key).getAttribute('d');
      harness.renderer.render(model({ projection: 'mercator' }));
      expect(harness.countryPath(first.key).getAttribute('d')).not.toBe(before);
      expect(lastViewport()).toEqual({ zoom: 1, rotation: [0, 0] });
    });

    it('en el globo, el zoom cambia la escala de la proyección', () => {
      const [first] = countries();
      harness.renderer.render(model({ projection: 'orthographic' }));
      const before = harness.countryPath(first.key).getAttribute('d');
      harness.renderer.zoomBy(2);
      expect(lastViewport()?.zoom).toBeCloseTo(2);
      expect(harness.countryPath(first.key).getAttribute('d')).not.toBe(before);
    });

    it('restablecer la vista vuelve a zoom 1', () => {
      harness.renderer.zoomBy(4);
      harness.renderer.resetView();
      expect(lastViewport()).toEqual({ zoom: 1, rotation: [0, 0] });
    });

    it('el tamaño nuevo recoloca el mapa', () => {
      const [first] = countries();
      const before = harness.countryPath(first.key).getAttribute('d');
      harness.renderer.resize(400, 300);
      expect(harness.countryPath(first.key).getAttribute('d')).not.toBe(before);
    });

    it('destroy quita el dibujo y los listeners, y después las llamadas no hacen nada', () => {
      const [first] = countries();
      const path = harness.countryPath(first.key);
      harness.renderer.destroy();

      expect(harness.svg.childElementCount).toBe(0);
      path.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(harness.clicked).toEqual([]);
      const listeners = (harness.svg as unknown as { __on?: unknown[] }).__on ?? [];
      expect(listeners).toHaveLength(0);

      expect(() => {
        harness.renderer.render(model({ projection: 'mercator' }));
        harness.renderer.zoomBy(2);
        harness.renderer.resetView();
        harness.renderer.resize(100, 100);
        harness.renderer.destroy();
      }).not.toThrow();
      expect(harness.svg.childElementCount).toBe(0);
    });
  });
}

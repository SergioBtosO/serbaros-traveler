import type { CountryShape } from '../presentation/map/world-atlas';
import {
  DEFAULT_MAP_ROUTE_STYLE,
  type CountryHover,
  type MapLeg,
  type MapOrigin,
  type MapStop,
  type MapViewModel,
  type MapViewport,
} from '../presentation/map/map-view-model';
import type { WorldMapCallbacks, WorldMapRenderer } from '../presentation/map/world-map-renderer';

const SVG_NS = 'http://www.w3.org/2000/svg';

interface Harness {
  readonly renderer: WorldMapRenderer;
  readonly svg: SVGSVGElement;
  readonly clicked: string[];
  readonly hovers: (CountryHover | null)[];
  readonly stopHovers: (CountryHover | null)[];
  readonly legHovers: (CountryHover | null)[];
  readonly viewports: MapViewport[];
  countryPath(key: string): SVGPathElement;
}

const tooltip = { title: 'Lugar', detail: 'Parada #1', color: '#10b981' };
const PIN_A: MapStop = {
  id: '0.000_0.000',
  lat: 0,
  lon: 0,
  color: '#10b981',
  label: 'Origen',
  repeated: false,
  tooltip,
};
const PIN_B: MapStop = {
  ...PIN_A,
  id: '10.000_10.000',
  lat: 10,
  lon: 10,
  label: 'B (2,3)',
  repeated: true,
};
const LEG_AB: MapLeg = {
  id: 'leg-b',
  from: { lat: 0, lon: 0 },
  to: { lat: 10, lon: 10 },
  color: '#38bdf8',
  occurrence: 1,
  transport: 'train',
  transportColor: '#14b8a6',
  tooltip: { title: 'Origen → B', detail: 'Transporte: Tren', color: '#14b8a6' },
};
const LEG_BACK: MapLeg = {
  ...LEG_AB,
  id: 'leg-back',
  from: LEG_AB.to,
  to: LEG_AB.from,
  occurrence: 2,
};

const HOME: MapOrigin = {
  id: 'origin-1',
  lat: 5,
  lon: -5,
  label: 'Casa',
  joinsAt: { lat: 0, lon: 0 },
  tooltip: { title: 'Casa', detail: 'Origen • 2 personas', color: '#f59e0b' },
};

/** Antípoda de PIN_A: en el globo sin girar queda detrás. */
const PIN_FAR: MapStop = { ...PIN_A, id: '0.000_180.000', lon: 180, label: 'Lejos' };

const model = (patch: Partial<MapViewModel> = {}): MapViewModel => ({
  projection: 'naturalEarth',
  paintedCountries: new Map(),
  stops: [],
  legs: [],
  routeStyle: DEFAULT_MAP_ROUTE_STYLE,
  origins: [],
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
      const stopHovers: (CountryHover | null)[] = [];
      const legHovers: (CountryHover | null)[] = [];
      const viewports: MapViewport[] = [];
      const callbacks: WorldMapCallbacks = {
        countryClicked: (key) => clicked.push(key),
        countryHovered: (hover) => hovers.push(hover),
        stopHovered: (hover) => stopHovers.push(hover),
        legHovered: (hover) => legHovers.push(hover),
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
        stopHovers,
        legHovers,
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

    it('dibuja un pin por parada, con anillo si se repite, y los quita al vaciar la ruta', () => {
      const pins = () => harness.svg.querySelectorAll('[data-stop]');
      harness.renderer.render(model({ stops: [PIN_A, PIN_B] }));
      expect(pins()).toHaveLength(2);
      expect(harness.svg.querySelector(`[data-stop="${PIN_B.id}"]`)?.classList).toContain(
        'is-repeated',
      );
      expect(harness.svg.querySelector(`[data-stop="${PIN_A.id}"]`)?.textContent).toContain(
        PIN_A.label,
      );
      harness.renderer.render(model({ stops: [] }));
      expect(pins()).toHaveLength(0);
    });

    it('los nombres de pines cercanos no se pisan: cambian de lado o se ocultan hasta acercar', () => {
      const near: MapStop = { ...PIN_A, id: '0.000_10.000', lon: 10, label: 'Cerca' };
      const stacked = [1, 2, 3].map((n): MapStop => ({
        ...near,
        id: `0.000_10.00${n}`,
        lon: 10 + n / 1000,
        label: `Encima ${n}`,
      }));
      const side = (stop: MapStop) =>
        harness.svg
          .querySelector(`[data-stop="${stop.id}"] .tr-map-stop-label`)
          ?.getAttribute('data-side');
      const hidden = (stop: MapStop) =>
        harness.svg
          .querySelector(`[data-stop="${stop.id}"]`)
          ?.classList.contains('is-label-hidden');

      harness.renderer.render(model({ stops: [PIN_A, near] }));
      // Con el mapa entero, el nombre de A a la derecha pisaría el pin de al lado.
      expect(side(PIN_A)).toBe('left');
      expect(side(near)).toBe('right');

      // Varios pines casi encima de otro: llenan los cuatro lados y al último se le oculta el nombre.
      harness.renderer.render(model({ stops: [PIN_A, near, ...stacked] }));
      expect(stacked.map(side)).toEqual(['top', 'bottom', null]);
      expect(hidden(stacked[2])).toBe(true);

      // Al acercar hay sitio de sobra y todos vuelven a la derecha.
      harness.renderer.render(model({ stops: [PIN_A, near] }));
      for (let i = 0; i < 20; i++) harness.renderer.zoomBy(1.5);
      expect(side(PIN_A)).toBe('right');
      expect(side(near)).toBe('right');
    });

    it('con ratón emite el pin bajo el puntero y `null` al salir', () => {
      harness.renderer.render(model({ stops: [PIN_A] }));
      const pin = harness.svg.querySelector(`[data-stop="${PIN_A.id}"]`)!;
      pin.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 5, clientY: 5 }));
      expect(harness.stopHovers.at(-1)?.key).toBe(PIN_A.id);
      pin.dispatchEvent(new MouseEvent('pointerleave', { bubbles: true }));
      expect(harness.stopHovers.at(-1)).toBeNull();
    });

    it('en el globo oculta los pines del otro lado', () => {
      harness.renderer.render(model({ projection: 'orthographic', stops: [PIN_A, PIN_FAR] }));
      const display = (id: string) =>
        harness.svg.querySelector(`[data-stop="${id}"]`)?.getAttribute('display');
      expect(display(PIN_A.id)).toBeNull();
      expect(display(PIN_FAR.id)).toBe('none');
    });

    it('dibuja una línea, una flecha y una insignia por tramo, con el estilo del modelo', () => {
      harness.renderer.render(model({ legs: [LEG_AB, LEG_BACK] }));
      const routes = harness.svg.querySelectorAll<SVGPathElement>('[data-leg]');
      expect(routes).toHaveLength(2);
      // Ida y vuelta: arcos distintos aunque unan las mismas ciudades.
      expect(routes[0].getAttribute('d')).not.toBe(routes[1].getAttribute('d'));
      expect(routes[0].getAttribute('d')).toMatch(/Q/);
      expect(harness.svg.querySelectorAll('.tr-map-route-arrow')).toHaveLength(2);
      expect(harness.svg.querySelectorAll('[data-leg-badge]')).toHaveLength(2);
      expect(routes[0].classList).toContain('is-animated');

      harness.renderer.render(
        model({
          legs: [LEG_AB],
          routeStyle: {
            ...DEFAULT_MAP_ROUTE_STYLE,
            curveStyle: 'straight',
            dashStyle: 'solid',
            showArrows: false,
          },
        }),
      );
      const straight = harness.svg.querySelector('[data-leg]')!;
      expect(straight.getAttribute('d')).toMatch(/^M[^Q]+L/);
      expect(straight.hasAttribute('stroke-dasharray')).toBe(false);
      expect(harness.svg.querySelectorAll('.tr-map-route-arrow')).toHaveLength(0);

      harness.renderer.render(model({ legs: [] }));
      expect(harness.svg.querySelectorAll('[data-leg]')).toHaveLength(0);
    });

    it('con ratón emite el tramo de la insignia bajo el puntero', () => {
      harness.renderer.render(model({ legs: [LEG_AB] }));
      const badge = harness.svg.querySelector('[data-leg-badge]')!;
      badge.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 3, clientY: 3 }));
      expect(harness.legHovers.at(-1)?.key).toBe(LEG_AB.id);
      badge.dispatchEvent(new MouseEvent('pointerleave', { bubbles: true }));
      expect(harness.legHovers.at(-1)).toBeNull();
    });

    it('en el globo los tramos son geodésicas', () => {
      harness.renderer.render(model({ projection: 'orthographic', legs: [LEG_AB] }));
      const d = harness.svg.querySelector('[data-leg]')?.getAttribute('d') ?? '';
      expect(d).toMatch(/^M/);
      expect(d).not.toMatch(/Q/);
    });

    it('dibuja la casa de cada origen y la línea punteada hasta donde se unen', () => {
      harness.renderer.render(
        model({ origins: [HOME, { ...HOME, id: 'origin-2', joinsAt: null }] }),
      );
      expect(harness.svg.querySelectorAll('[data-origin]')).toHaveLength(2);
      expect(harness.svg.querySelector('[data-origin="origin-1"]')?.textContent).toContain('Casa');
      // Sin parada a la que unirse, no hay línea.
      expect(harness.svg.querySelectorAll('[data-origin-line]')).toHaveLength(1);
      const pin = harness.svg.querySelector('[data-origin="origin-1"]')!;
      pin.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 2, clientY: 2 }));
      expect(harness.stopHovers.at(-1)?.key).toBe('origin-1');
      harness.renderer.render(model({ origins: [] }));
      expect(harness.svg.querySelectorAll('[data-origin], [data-origin-line]')).toHaveLength(0);
    });

    it('acerca y aleja dentro de los límites de 1 a 300', () => {
      harness.renderer.zoomBy(1.5);
      expect(lastViewport()?.zoom).toBeCloseTo(1.5);
      for (let i = 0; i < 20; i++) harness.renderer.zoomBy(1.5);
      expect(lastViewport()?.zoom).toBe(300);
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

    it('P14: tocar un pin centra el mapa; en las planas acerca a ×5,5', () => {
      harness.renderer.render(model({ stops: [PIN_B] }));
      harness.svg
        .querySelector(`[data-stop="${PIN_B.id}"]`)!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(lastViewport()?.zoom).toBeCloseTo(5.5);
      // El clic en un pin no pinta el país de debajo.
      expect(harness.clicked).toEqual([]);
    });

    it('P14: en el globo, centrar gira hasta poner el punto delante', () => {
      harness.renderer.render(model({ projection: 'orthographic', stops: [PIN_A, PIN_FAR] }));
      harness.renderer.focusOn({ lat: PIN_FAR.lat, lon: PIN_FAR.lon });
      expect(lastViewport()?.rotation[0]).toBeCloseTo(-180);
      const display = (id: string) =>
        harness.svg.querySelector(`[data-stop="${id}"]`)?.getAttribute('display');
      expect(display(PIN_FAR.id)).toBeNull();
      expect(display(PIN_A.id)).toBe('none');
    });

    it('P14: la insignia lleva el icono del medio y lo cambia con él', () => {
      harness.renderer.render(model({ legs: [LEG_AB] }));
      const badge = () => harness.svg.querySelector(`[data-leg-badge="${LEG_AB.id}"]`)!;
      expect(badge().getAttribute('data-transport')).toBe('train');
      const icon = () => badge().querySelector('.tr-map-route-badge-icon')!;
      expect(icon().children.length).toBeGreaterThan(0);
      const train = icon().innerHTML;
      harness.renderer.render(model({ legs: [{ ...LEG_AB, transport: 'ship' }] }));
      expect(badge().getAttribute('data-transport')).toBe('ship');
      expect(icon().innerHTML).not.toBe(train);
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

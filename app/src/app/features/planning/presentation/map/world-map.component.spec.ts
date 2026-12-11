import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { CountryDescriber, MapCountry, MapViewModel } from './map-view-model';
import { WORLD_ATLAS_LOADER, type CountryShape, type WorldAtlasLoader } from './world-atlas';
import { WorldMapComponent } from './world-map.component';
import {
  WORLD_MAP_RENDERER,
  type WorldMapCallbacks,
  type WorldMapRenderer,
} from './world-map-renderer';

/** Doble del motor: registra las llamadas y deja disparar las intenciones. */
class FakeRenderer implements WorldMapRenderer {
  callbacks: WorldMapCallbacks | null = null;
  mounted: readonly CountryShape[] = [];
  readonly models: MapViewModel[] = [];
  readonly zooms: number[] = [];
  resets = 0;
  destroyed = false;

  mount(_svg: SVGSVGElement, countries: readonly CountryShape[], callbacks: WorldMapCallbacks) {
    this.mounted = countries;
    this.callbacks = callbacks;
  }
  render(model: MapViewModel) {
    this.models.push(model);
  }
  resize() {
    /* el tamaño lo prueba el contrato del motor */
  }
  zoomBy(factor: number) {
    this.zooms.push(factor);
  }
  resetView() {
    this.resets++;
  }
  focusOn() {
    // El componente no lo llama: el motor centra al tocar un pin.
  }
  destroy() {
    this.destroyed = true;
  }
}

const SHAPES: readonly CountryShape[] = [
  {
    key: '010',
    nameEn: 'Alpha',
    feature: { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [0, 0] } },
  },
];

@Component({
  imports: [WorldMapComponent],
  template: `@if (shown()) {
    <tr-world-map
      [paintedCountries]="painted()"
      [describeCountry]="describe"
      (countryClicked)="clicked.push($event)"
    />
  }`,
})
class HostComponent {
  readonly shown = signal(true);
  readonly painted = signal<ReadonlyMap<string, string>>(new Map());
  readonly clicked: MapCountry[] = [];
  readonly describe: CountryDescriber = (country) => ({
    title: `ES ${country.nameEn}`,
    detail: this.painted().has(country.key) ? 'Pintado' : 'Sin seleccionar',
    color: this.painted().get(country.key) ?? null,
  });
}

function setup(loader: WorldAtlasLoader = () => Promise.resolve(SHAPES)) {
  const renderers: FakeRenderer[] = [];
  TestBed.configureTestingModule({
    imports: [HostComponent],
    providers: [{ provide: WORLD_ATLAS_LOADER, useValue: loader }],
  });
  TestBed.overrideComponent(WorldMapComponent, {
    set: {
      providers: [
        {
          provide: WORLD_MAP_RENDERER,
          useValue: () => {
            const renderer = new FakeRenderer();
            renderers.push(renderer);
            return renderer;
          },
        },
      ],
    },
  });
  const fixture = TestBed.createComponent(HostComponent);
  const el = fixture.nativeElement as HTMLElement;
  const button = (name: string) =>
    [...el.querySelectorAll('button')].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === name,
    ) as HTMLButtonElement;
  return { fixture, el, renderers, button, host: fixture.componentInstance };
}

async function settle(fixture: { detectChanges(): void; whenStable(): Promise<unknown> }) {
  for (let i = 0; i < 6; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    await fixture.whenStable();
  }
}

describe('WorldMapComponent (TV1-025, TV1-026)', () => {
  it('muestra «Cargando mapa…» y, con el atlas, monta el motor y pinta el modelo', async () => {
    let resolve: (shapes: readonly CountryShape[]) => void = () => undefined;
    const { fixture, el, renderers } = setup(() => new Promise((r) => (resolve = r)));
    fixture.detectChanges();
    await settle(fixture);
    expect(el.querySelector('[role=status]')?.textContent).toContain('Cargando mapa');

    resolve(SHAPES);
    await settle(fixture);
    expect(el.querySelector('[role=status]')).toBeNull();
    expect(renderers).toHaveLength(1);
    expect(renderers[0].mounted).toBe(SHAPES);
    expect(renderers[0].models.at(-1)?.projection).toBe('naturalEarth');
  });

  it('pasa los países pintados al motor cuando cambian', async () => {
    const { fixture, renderers, host } = setup();
    fixture.detectChanges();
    await settle(fixture);
    host.painted.set(new Map([['010', '#10b981']]));
    await settle(fixture);
    expect(renderers[0].models.at(-1)?.paintedCountries.get('010')).toBe('#10b981');
  });

  it('cambia de proyección con los botones y marca la elegida', async () => {
    const { fixture, renderers, button } = setup();
    fixture.detectChanges();
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    const menu = el.querySelector<HTMLButtonElement>('[aria-label="Tipo de mapa"]')!;
    expect(el.querySelector('#map-projection-menu')).toBeNull();
    menu.click();
    await settle(fixture);
    expect(menu.getAttribute('aria-expanded')).toBe('true');
    expect(button('Natural Earth').getAttribute('aria-pressed')).toBe('true');

    button('Globo 3D').click();
    await settle(fixture);
    expect(renderers[0].models.at(-1)?.projection).toBe('orthographic');
    // Elegir cierra el menú.
    expect(el.querySelector('#map-projection-menu')).toBeNull();
    menu.click();
    await settle(fixture);
    expect(button('Globo 3D').getAttribute('aria-pressed')).toBe('true');
    expect(button('Natural Earth').getAttribute('aria-pressed')).toBe('false');
  });

  it('acerca, aleja y restablece; deshabilita cada botón en su límite', async () => {
    const { fixture, renderers, button } = setup();
    fixture.detectChanges();
    await settle(fixture);
    const renderer = renderers[0];
    expect(button('Alejar mapa').disabled).toBe(true);

    button('Acercar mapa').click();
    expect(renderer.zooms).toEqual([1.5]);
    renderer.callbacks?.viewportChanged({ zoom: 1.5, rotation: [0, 0] });
    await settle(fixture);
    expect(button('Alejar mapa').disabled).toBe(false);

    button('Alejar mapa').click();
    button('Restablecer vista del mapa').click();
    expect(renderer.zooms).toEqual([1.5, 1 / 1.5]);
    expect(renderer.resets).toBe(1);

    renderer.callbacks?.viewportChanged({ zoom: 300, rotation: [0, 0] });
    await settle(fixture);
    expect(button('Acercar mapa').disabled).toBe(true);
  });

  it('reenvía el clic en un país', async () => {
    const { fixture, renderers, host } = setup();
    fixture.detectChanges();
    await settle(fixture);
    renderers[0].callbacks?.countryClicked('010');
    renderers[0].callbacks?.countryClicked('999');
    expect(host.clicked).toEqual([{ key: '010', nameEn: 'Alpha' }]);
  });

  it('TV1-027: muestra el tooltip del país bajo el puntero, lo actualiza al pintar y lo quita al salir', async () => {
    const { fixture, renderers, host, el } = setup();
    fixture.detectChanges();
    await settle(fixture);
    const tooltip = () => el.querySelector<HTMLElement>('[data-testid=map-tooltip]');
    expect(tooltip()).toBeNull();

    renderers[0].callbacks?.countryHovered({ key: '010', x: 120, y: 80 });
    await settle(fixture);
    expect(tooltip()?.textContent).toContain('ES Alpha');
    expect(tooltip()?.textContent).toContain('Sin seleccionar');
    expect(tooltip()?.style.left).toBe('120px');

    host.painted.set(new Map([['010', '#10b981']]));
    await settle(fixture);
    expect(tooltip()?.textContent).toContain('Pintado');

    renderers[0].callbacks?.countryHovered(null);
    await settle(fixture);
    expect(tooltip()).toBeNull();
  });

  it('si el atlas no carga, avisa y «Reintentar» lo vuelve a pedir', async () => {
    let calls = 0;
    const { fixture, el, renderers, button } = setup(() =>
      ++calls === 1 ? Promise.reject(new Error('sin atlas')) : Promise.resolve(SHAPES),
    );
    fixture.detectChanges();
    await settle(fixture);
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se pudo cargar el mapa');
    expect(renderers).toHaveLength(0);
    expect(button('Acercar mapa').disabled).toBe(true);

    button('Reintentar').click();
    await settle(fixture);
    expect(el.querySelector('[role=alert]')).toBeNull();
    expect(renderers).toHaveLength(1);
  });

  it('al desmontarse destruye el motor', async () => {
    const { fixture, renderers, host } = setup();
    fixture.detectChanges();
    await settle(fixture);
    host.shown.set(false);
    await settle(fixture);
    expect(renderers[0].destroyed).toBe(true);
  });

  it('si se desmonta antes de tener el atlas, no llega a montar el motor', async () => {
    let resolve: (shapes: readonly CountryShape[]) => void = () => undefined;
    const { fixture, renderers, host } = setup(() => new Promise((r) => (resolve = r)));
    fixture.detectChanges();
    await settle(fixture);
    host.shown.set(false);
    await settle(fixture);
    resolve(SHAPES);
    await settle(fixture);
    expect(renderers).toHaveLength(0);
  });
});

import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import type { Currency } from '@/shared/kernel/domain/currency';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { Geocoder, type GeocoderScope, type PlaceCandidate } from '../application/geocoder';
import { PlanEditor } from '../application/plan-editor';
import {
  AddRouteStop,
  MoveRouteStop,
  RemoveRouteStop,
  SetStopNights,
} from '../application/route-stop.use-cases';
import { SearchPlacesQuery } from '../application/search-places.query';
import { ToggleCountry } from '../application/toggle-country.use-case';
import { GetTripPlanQuery } from '../application/trip-plan.use-cases';
import type { CountryKey } from '../domain/painted-country';
import { editingRoute, type TripPlan } from '../domain/trip-plan';
import { InMemoryTripPlanRepository } from '../testing/in-memory-trip-plan-repository';
import { StubPlanTripReader } from '../testing/stub-plan-trip-reader';
import { planTripId, samplePlan } from '../testing/trip-plan-fixtures';
import type { MapViewModel } from './map/map-view-model';
import { WORLD_ATLAS_LOADER, type CountryShape } from './map/world-atlas';
import {
  WORLD_MAP_RENDERER,
  type WorldMapCallbacks,
  type WorldMapRenderer,
} from './map/world-map-renderer';
import { WorldMapComponent } from './map/world-map.component';
import { PlannerPage } from './planner.page';

/** País cuadrado alrededor de un punto, para que `locateCountry` lo encuentre por geometría. */
const shape = (key: string, nameEn: string, lon = 0, lat = 0): CountryShape => ({
  key,
  nameEn,
  feature: {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [lon - 2, lat - 2],
          [lon - 2, lat + 2],
          [lon + 2, lat + 2],
          [lon + 2, lat - 2],
          [lon - 2, lat - 2],
        ],
      ],
    },
  },
});
/** Tres países del atlas, en inglés y desordenados: la lista los muestra en español y por orden. */
const SHAPES = [
  shape('724', 'Spain', -3, 40),
  shape('076', 'Brazil', -50, -10),
  shape('392', 'Japan'),
];
const MADRID: PlaceCandidate = {
  name: 'Madrid',
  countryNameEs: 'España',
  countryNameEn: 'Spain',
  point: { lat: 40.42, lon: -3.7 },
};
/** Sin nombre de país: se reconoce por geometría. */
const RIO: PlaceCandidate = {
  name: 'Río',
  countryNameEs: '',
  countryNameEn: '',
  point: { lat: -10.5, lon: -50.5 },
};

class FakeGeocoder extends Geocoder {
  readonly calls: [string, GeocoderScope][] = [];
  async search(query: string, scope: GeocoderScope): Promise<readonly PlaceCandidate[]> {
    this.calls.push([query, scope]);
    if (scope === 'world') return [RIO];
    return query.toLowerCase().startsWith('mad') ? [MADRID] : [];
  }
}

async function setup(plan: TripPlan | null = samplePlan(1)) {
  const tripId = plan?.tripId ?? planTripId(9);
  const plans = new InMemoryTripPlanRepository(plan ? [plan] : []);
  const editor = new PlanEditor(
    plans,
    new StubPlanTripReader(new Map([[tripId, 'EUR' as Currency]])),
    new SequentialIdGenerator(),
    new FixedClock(),
  );
  const geocoder = new FakeGeocoder();
  const models: MapViewModel[] = [];
  let callbacks: WorldMapCallbacks | null = null;
  const renderer: WorldMapRenderer = {
    mount: (_svg, _countries, cb) => void (callbacks = cb),
    render: (model) => void models.push(model),
    resize: () => undefined,
    zoomBy: () => undefined,
    resetView: () => undefined,
    destroy: () => undefined,
  };
  TestBed.configureTestingModule({
    imports: [PlannerPage],
    providers: [
      { provide: GetTripPlanQuery, useValue: new GetTripPlanQuery(plans) },
      { provide: ToggleCountry, useValue: new ToggleCountry(editor) },
      { provide: AddRouteStop, useValue: new AddRouteStop(editor, new SequentialIdGenerator()) },
      { provide: RemoveRouteStop, useValue: new RemoveRouteStop(editor) },
      { provide: MoveRouteStop, useValue: new MoveRouteStop(editor) },
      { provide: SetStopNights, useValue: new SetStopNights(editor) },
      { provide: SearchPlacesQuery, useValue: new SearchPlacesQuery(geocoder) },
      {
        provide: ActivatedRoute,
        useValue: { parent: { paramMap: new BehaviorSubject(convertToParamMap({ tripId })) } },
      },
      { provide: WORLD_ATLAS_LOADER, useValue: () => Promise.resolve(SHAPES) },
    ],
  });
  TestBed.overrideComponent(WorldMapComponent, {
    set: { providers: [{ provide: WORLD_MAP_RENDERER, useValue: () => renderer }] },
  });
  const fixture = TestBed.createComponent(PlannerPage);
  const el = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    for (let i = 0; i < 8; i++) {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await fixture.whenStable();
    }
  };
  await settle();
  const button = (text: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(text),
    )!;
  const byLabel = (label: string) =>
    el.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
  const type = async (selector: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };
  return {
    el,
    plans,
    geocoder,
    models,
    settle,
    button,
    byLabel,
    type,
    saved: async () => (await plans.get(tripId))!,
    mapCallbacks: () => callbacks,
    status: () => el.querySelector('[data-testid=planner-status]')?.textContent?.trim(),
    stopNames: () =>
      Array.from(el.querySelectorAll('[data-testid=stop-list] li')).map((li) =>
        li
          .querySelector('p')
          ?.textContent?.replace(/^\s*Parada \d+:\s*/, '')
          .replace(/\s+\d\.ª vez.*$/, '')
          .trim(),
      ),
    showCountries: async () => {
      button('Países').click();
      await settle();
    },
  };
}

describe('PlannerPage · países (TV1-027)', () => {
  it('pasa al mapa los países pintados del plan y lista los del atlas en español, por orden', async () => {
    const plan = samplePlan(1);
    const { models, el, showCountries } = await setup(plan);
    expect([...models.at(-1)!.paintedCountries.keys()].sort()).toEqual(
      Object.keys(plan.paintedCountries).sort(),
    );
    await showCountries();
    const names = Array.from(el.querySelectorAll('[data-country-key]')).map((b) =>
      b.querySelector('.truncate')?.textContent?.trim(),
    );
    expect(names).toEqual(['Brasil', 'España', 'Japón']);
    // RN-32: el % se calcula sobre los países del atlas (aquí, 3).
    expect(el.querySelector('[data-testid=country-stats]')?.textContent).toContain('de 3 países');
  });

  it('pintar desde la lista o el mapa usa el pincel elegido, guarda y avisa', async () => {
    const { el, button, settle, status, showCountries, mapCallbacks, saved } = await setup(null);
    await showCountries();
    const listButton = (key: string) =>
      el.querySelector<HTMLButtonElement>(`[data-country-key="${key}"]`)!;

    listButton('724').click();
    await settle();
    expect(status()).toBe('España pintado como Visitado');
    expect(listButton('724').textContent).toContain('Visitado');

    button('Favorito').click();
    await settle();
    mapCallbacks()?.countryClicked('076');
    await settle();
    expect(status()).toBe('Brasil pintado como Favorito');

    const picker = el.querySelector<HTMLInputElement>('[data-testid=brush-custom-color]')!;
    picker.value = '#123456';
    picker.dispatchEvent(new Event('input'));
    await settle();
    listButton('076').click();
    await settle();
    expect(status()).toBe('Brasil actualizado como Personalizado');
    expect((await saved()).paintedCountries['076' as CountryKey]).toMatchObject({
      category: 'custom',
      color: '#123456',
    });
  });

  it('busca países sin tildes, en español o en inglés', async () => {
    const { el, type, showCountries } = await setup();
    await showCountries();
    const keys = () =>
      Array.from(el.querySelectorAll('[data-country-key]')).map((b) =>
        b.getAttribute('data-country-key'),
      );
    await type('#country-search', 'japon');
    expect(keys()).toEqual(['392']);
    await type('#country-search', 'SPAIN');
    expect(keys()).toEqual(['724']);
  });
});

describe('PlannerPage · paradas (TV1-027)', () => {
  it('sugiere de la lista rápida al escribir y añade la parada con su pin y su país (RN-30)', async () => {
    const { geocoder, type, button, settle, status, stopNames, models, saved } = await setup(null);
    await type('#city-search', 'mad');
    expect(geocoder.calls.at(-1)).toEqual(['mad', 'popular']);
    button('+ Añadir').click();
    await settle();

    expect(status()).toBe('Madrid añadida (Parada #1)');
    expect(stopNames()).toEqual(['Madrid']);
    expect(models.at(-1)?.stops.map((s) => s.label)).toEqual(['Madrid']);
    const plan = await saved();
    expect(editingRoute(plan).stops[0].place).toMatchObject({ name: 'Madrid', countryKey: '724' });
    // «Pintar el país al añadir» está activado: España queda pintada con el pincel.
    expect(Object.keys(plan.paintedCountries)).toEqual(['724']);
  });

  it('«Buscar» va al mundo, muestra la atribución de OSM y reconoce el país por geometría', async () => {
    const { geocoder, type, button, settle, el, saved } = await setup(null);
    await type('#city-search', 'Rio');
    button('Buscar').click();
    await settle();
    expect(geocoder.calls.at(-1)).toEqual(['Rio', 'world']);
    expect(el.querySelector('[data-testid=city-results]')?.textContent).toContain(
      'colaboradores de OpenStreetMap',
    );
    button('+ Añadir').click();
    await settle();
    expect(editingRoute(await saved()).stops[0].place.countryKey).toBe('076');
  });

  it('sin «Pintar el país al añadir», la parada no pinta su país', async () => {
    const { el, type, button, settle, saved } = await setup(null);
    el.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    await settle();
    await type('#city-search', 'mad');
    button('+ Añadir').click();
    await settle();
    expect((await saved()).paintedCountries).toEqual({});
  });

  it('marca la ciudad que ya está en la ruta y la añade como 2.ª vez (RN-26)', async () => {
    const { type, button, settle, status, el, models } = await setup(null);
    for (const label of ['+ Añadir', 'Repetir']) {
      await type('#city-search', 'mad');
      button(label).click();
      await settle();
    }
    expect(status()).toBe('Madrid añadida de nuevo (Parada #2)');
    expect(el.querySelector('[data-testid=stop-list]')?.textContent).toContain('2.ª vez');
    // Comparten pin, con anillo y los dos números.
    expect(models.at(-1)?.stops).toMatchObject([{ label: 'Madrid (1,2)', repeated: true }]);
  });

  it('reordena, cambia las noches y quita paradas de la ruta del plan', async () => {
    const { el, byLabel, settle, stopNames, saved, status } = await setup();
    expect(stopNames()).toEqual(['Tokio', 'Kioto', 'Seúl']);

    byLabel('Subir Seúl').click();
    await settle();
    expect(stopNames()).toEqual(['Tokio', 'Seúl', 'Kioto']);
    expect(status()).toBe('Seúl ahora es la parada #2');
    expect(byLabel('Subir Tokio').disabled).toBe(true);

    const nights = el.querySelector<HTMLInputElement>('[aria-label="Noches en Kioto"]')!;
    nights.value = '4';
    nights.dispatchEvent(new Event('change'));
    await settle();
    expect(status()).toBe('Kioto: 4 noches');
    const kyoto = editingRoute(await saved()).stops.find((s) => s.place.name === 'Kioto');
    expect(kyoto?.nights).toBe(4);

    byLabel('Quitar Tokio').click();
    await settle();
    expect(stopNames()).toEqual(['Seúl', 'Kioto']);
    expect(status()).toBe('Tokio eliminada');
    expect(editingRoute(await saved()).stops.map((s) => s.place.name)).toEqual(['Seúl', 'Kioto']);
  });
});

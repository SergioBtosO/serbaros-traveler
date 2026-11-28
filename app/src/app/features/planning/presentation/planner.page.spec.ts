import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import type { Currency } from '@/shared/kernel/domain/currency';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { RecordingEventPublisher } from '@/shared/kernel/testing/recording-event-publisher';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { Geocoder, type GeocoderScope, type PlaceCandidate } from '../application/geocoder';
import { AgendaRouteWork, HasAgendaRouteWorkQuery } from '../application/agenda-route-work';
import { PlanEditor } from '../application/plan-editor';
import {
  AddRouteStop,
  MoveRouteStop,
  RemoveRouteStop,
  SetLegConnection,
  SetStopNights,
  SetStopTransport,
} from '../application/route-stop.use-cases';
import {
  CreateRoute,
  DeleteRoute,
  RenameRoute,
  SelectEditingRoute,
  SetAgendaRoute,
} from '../application/route.use-cases';
import { SearchPlacesQuery } from '../application/search-places.query';
import { ClearMap, ToggleCountry } from '../application/toggle-country.use-case';
import { UpdateRouteStyle } from '../application/update-route-style.use-case';
import { ConvertStopToOrigin } from '../application/convert-stop-to-origin.use-case';
import { TripOrigins } from '../application/trip-origins';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { InMemoryTripOrigins } from '../testing/in-memory-trip-origins';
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
import { PlannerStore } from './planner.store';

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

/** D-43: ¿hay trabajo en la ruta de agenda? Lo decide cada test. */
class FakeAgendaRouteWork extends AgendaRouteWork {
  work = false;
  async hasWork(): Promise<boolean> {
    return this.work;
  }
}

async function setup(
  plan: TripPlan | null = samplePlan(1),
  prepare?: (origins: InMemoryTripOrigins) => unknown,
  loadAtlas: () => Promise<readonly CountryShape[]> = () => Promise.resolve(SHAPES),
) {
  const tripId = plan?.tripId ?? planTripId(9);
  const plans = new InMemoryTripPlanRepository(plan ? [plan] : []);
  const editor = new PlanEditor(
    plans,
    new StubPlanTripReader(new Map([[tripId, 'EUR' as Currency]])),
    new SequentialIdGenerator(),
    new FixedClock(),
  );
  const geocoder = new FakeGeocoder();
  const origins = new InMemoryTripOrigins([{ name: 'Ana' }, { name: 'Luis' }]);
  await prepare?.(origins);
  const tx: TransactionRunner = { run: (work) => work() };
  const events = new RecordingEventPublisher();
  const agendaWork = new FakeAgendaRouteWork();
  const models: MapViewModel[] = [];
  let callbacks: WorldMapCallbacks | null = null;
  const renderer: WorldMapRenderer = {
    mount: (_svg, _countries, cb) => void (callbacks = cb),
    render: (model) => void models.push(model),
    resize: () => undefined,
    zoomBy: () => undefined,
    resetView: () => undefined,
    focusOn: () => undefined,
    destroy: () => undefined,
  };
  TestBed.configureTestingModule({
    imports: [PlannerPage],
    providers: [
      { provide: GetTripPlanQuery, useValue: new GetTripPlanQuery(plans) },
      { provide: ToggleCountry, useValue: new ToggleCountry(editor) },
      { provide: ClearMap, useValue: new ClearMap(editor) },
      { provide: AddRouteStop, useValue: new AddRouteStop(editor, new SequentialIdGenerator()) },
      { provide: RemoveRouteStop, useValue: new RemoveRouteStop(editor) },
      { provide: MoveRouteStop, useValue: new MoveRouteStop(editor) },
      { provide: SetStopNights, useValue: new SetStopNights(editor) },
      { provide: SetStopTransport, useValue: new SetStopTransport(editor) },
      { provide: SetLegConnection, useValue: new SetLegConnection(editor) },
      {
        provide: CreateRoute,
        useValue: new CreateRoute(editor, new SequentialIdGenerator(), new FixedClock()),
      },
      { provide: RenameRoute, useValue: new RenameRoute(editor) },
      { provide: SelectEditingRoute, useValue: new SelectEditingRoute(editor) },
      { provide: SetAgendaRoute, useValue: new SetAgendaRoute(editor, tx, events) },
      { provide: DeleteRoute, useValue: new DeleteRoute(editor, tx, events) },
      { provide: HasAgendaRouteWorkQuery, useValue: new HasAgendaRouteWorkQuery(agendaWork) },
      { provide: UpdateRouteStyle, useValue: new UpdateRouteStyle(editor) },
      { provide: TripOrigins, useValue: origins },
      { provide: ConvertStopToOrigin, useValue: new ConvertStopToOrigin(editor, origins, tx) },
      { provide: SearchPlacesQuery, useValue: new SearchPlacesQuery(geocoder) },
      {
        provide: ActivatedRoute,
        useValue: { parent: { paramMap: new BehaviorSubject(convertToParamMap({ tripId })) } },
      },
      { provide: WORLD_ATLAS_LOADER, useValue: loadAtlas },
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
    agendaWork,
    geocoder,
    origins,
    models,
    settle,
    button,
    byLabel,
    type,
    saved: async () => (await plans.get(tripId))!,
    mapCallbacks: () => callbacks,
    store: fixture.debugElement.injector.get(PlannerStore),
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

  it('M01: «Limpiar todo el mapa» pide confirmación y vacía países y paradas de la ruta en edición', async () => {
    const plan = samplePlan(1);
    const { models, el, settle, saved } = await setup(plan);
    el.querySelector<HTMLButtonElement>('[data-testid=clear-map]')!.click();
    await settle();
    expect(document.body.textContent).toContain('¿Limpiar todo el mapa?');
    expect(document.body.textContent).toContain('paradas de la ruta en edición «Ruta 1»');
    document.querySelector<HTMLButtonElement>('[data-testid=confirm-dialog-ok]')!.click();
    await settle();
    const after = await saved();
    expect(after.paintedCountries).toEqual({});
    expect(after.routes[0]!.stops).toEqual([]);
    expect(models.at(-1)!.paintedCountries.size).toBe(0);
    expect(models.at(-1)!.stops).toEqual([]);
    expect(el.querySelector('[data-testid=planner-status]')?.textContent).toContain(
      'restablecidos',
    );
  });

  it('M01: con el mapa ya vacío no abre la confirmación, avisa y no guarda nada', async () => {
    const { el, settle, status, plans } = await setup(null);
    el.querySelector<HTMLButtonElement>('[data-testid=clear-map]')!.click();
    await settle();
    expect(document.body.textContent).not.toContain('¿Limpiar todo el mapa?');
    expect(document.querySelector('[data-testid=confirm-dialog-ok]')).toBeNull();
    expect(status()).toBe('El mapa ya está limpio');
    expect(await plans.get(planTripId(9))).toBeNull();
  });

  it.each([
    [
      'solo países',
      (p: TripPlan): TripPlan => ({ ...p, routes: p.routes.map((r) => ({ ...r, stops: [] })) }),
    ],
    ['solo paradas', (p: TripPlan): TripPlan => ({ ...p, paintedCountries: {} })],
  ])('M01: con %s en la ruta en edición, sí pide confirmación', async (_, only) => {
    const { el, settle, status } = await setup(only(samplePlan(1)));
    el.querySelector<HTMLButtonElement>('[data-testid=clear-map]')!.click();
    await settle();
    expect(document.body.textContent).toContain('¿Limpiar todo el mapa?');
    expect(status()).not.toBe('El mapa ya está limpio');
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

describe('PlannerPage · apertura del plan (M1, segunda revisión de S04)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('abre el plan una sola vez aunque el atlas llegue después, sin borrar la búsqueda ni el aviso', async () => {
    const open = vi.spyOn(PlannerStore.prototype, 'open');
    let deliver!: (shapes: readonly CountryShape[]) => void;
    const atlas = new Promise<readonly CountryShape[]>((resolve) => (deliver = resolve));
    const { el, type, settle, status, showCountries } = await setup(null, undefined, () => atlas);
    await type('#city-search', 'mad');
    const results = () => el.querySelector('[data-testid=city-results]')?.textContent ?? '';
    expect(results()).toContain('Madrid');

    deliver(SHAPES);
    await settle();

    expect(open).toHaveBeenCalledTimes(1);
    expect(results()).toContain('Madrid');
    expect(status()).toBe('');
    await showCountries();
    expect(el.querySelectorAll('[data-country-key]')).toHaveLength(3);
  });

  // El mapa pide su propia copia del atlas con el mismo cargador: se cuentan las llamadas nuevas.
  it('pide el atlas una vez aunque se abra el plan de nuevo mientras llega', async () => {
    const loader = vi.fn(() => Promise.resolve(SHAPES));
    const { store, settle } = await setup(null, undefined, loader);
    const before = loader.mock.calls.length;
    await store.open(planTripId(9));
    await settle();
    expect(loader.mock.calls.length - before).toBe(0);
    expect(store.countries()).toHaveLength(3);
  });

  it('si el atlas falla (también de forma síncrona), el siguiente open() lo vuelve a pedir', async () => {
    let failures = 2; // la del mapa y la del Planificador
    const loader = vi.fn((): Promise<readonly CountryShape[]> => {
      if (failures-- > 0) throw new Error('sin red');
      return Promise.resolve(SHAPES);
    });
    const { store, settle } = await setup(null, undefined, loader);
    expect(store.countries()).toHaveLength(0);
    const before = loader.mock.calls.length;
    await store.open(planTripId(9));
    await settle();
    expect(loader.mock.calls.length - before).toBe(1);
    expect(store.countries()).toHaveLength(3);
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

describe('PlannerPage · rutas y tramos (TV1-028)', () => {
  const tabs = (el: HTMLElement) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('[role=tab]')).map((t) => ({
      name: t.querySelector('.truncate')?.textContent?.trim(),
      selected: t.getAttribute('aria-selected') === 'true',
      agenda: t.textContent?.includes('Agenda') ?? false,
    }));

  it('crea rutas vacías y copias hasta 3, cambia la que se edita y la de agenda', async () => {
    const { el, button, settle, status, stopNames, saved } = await setup();
    expect(tabs(el)).toEqual([{ name: 'Ruta 1', selected: true, agenda: true }]);

    button('Duplicar').click();
    await settle();
    expect(status()).toBe('Creada «Ruta 1 (copia)» a partir de «Ruta 1»');
    expect(stopNames()).toEqual(['Tokio', 'Kioto', 'Seúl']);

    button('Ruta vacía').click();
    await settle();
    expect(tabs(el).map((t) => t.name)).toEqual(['Ruta 1', 'Ruta 1 (copia)', 'Ruta 2']);
    expect(stopNames()).toEqual([]);
    expect(button('Ruta vacía').disabled).toBe(true);
    expect(el.querySelector('[data-testid=routes-count]')?.textContent).toContain('3 de 3');

    button('Usar para la agenda').click();
    await settle();
    expect(tabs(el).find((t) => t.agenda)?.name).toBe('Ruta 2');
    expect(status()).toBe('«Ruta 2» es ahora la ruta de Reservas, Agenda y Balance');

    el.querySelector<HTMLButtonElement>('[role=tab]')!.click();
    await settle();
    expect(tabs(el)[0].selected).toBe(true);
    const plan = await saved();
    expect(plan.editingRouteId).toBe(plan.routes[0].id);
    expect(plan.agendaRouteId).toBe(plan.routes[2].id);
  });

  it('renombra la ruta en edición y, si el nombre queda vacío, vuelve al anterior', async () => {
    const { el, settle, saved } = await setup();
    const input = el.querySelector<HTMLInputElement>('#route-name')!;
    input.value = 'Japón y Corea';
    input.dispatchEvent(new Event('change'));
    await settle();
    expect((await saved()).routes[0].name).toBe('Japón y Corea');
    input.value = '   ';
    input.dispatchEvent(new Event('change'));
    await settle();
    expect(input.value).toBe('Japón y Corea');
  });

  it('eliminar una ruta pide confirmación (D-21) y la agenda pasa a la que queda', async () => {
    const { el, button, settle, saved } = await setup();
    button('Ruta vacía').click();
    await settle();
    button('Usar para la agenda').click();
    await settle();
    button('Eliminar ruta').click();
    await settle();
    expect(document.body.textContent).toContain('Es la ruta usada en Reservas, Agenda y Balance');
    document.querySelector<HTMLButtonElement>('[data-testid=confirm-dialog-ok]')!.click();
    await settle();
    const plan = await saved();
    expect(plan.routes.map((r) => r.name)).toEqual(['Ruta 1']);
    expect(plan.agendaRouteId).toBe(plan.routes[0].id);
    expect(tabs(el)).toEqual([{ name: 'Ruta 1', selected: true, agenda: true }]);
  });

  it('D-43: con trabajo en la ruta de agenda, cambiarla pide confirmación', async () => {
    const { el, button, settle, saved, agendaWork } = await setup();
    button('Ruta vacía').click();
    await settle();
    agendaWork.work = true;
    button('Usar para la agenda').click();
    await settle();
    expect(document.body.textContent).toContain('tendrás que volver a aprobarla en Reservas');
    expect(tabs(el).find((t) => t.agenda)?.name).toBe('Ruta 1');
    document
      .querySelectorAll<HTMLButtonElement>('[data-testid=confirm-dialog-ok]')
      .forEach(
        (b) => b.closest('[role=alertdialog]') && b.textContent?.includes('Cambiar') && b.click(),
      );
    await settle();
    const plan = await saved();
    expect(plan.agendaRouteId).toBe(plan.routes[1].id);
  });

  it('D-43: sin trabajo cambia directamente; al borrar la de agenda con trabajo, el texto avisa', async () => {
    const { button, settle, saved, agendaWork } = await setup();
    button('Ruta vacía').click();
    await settle();
    button('Usar para la agenda').click();
    await settle();
    expect((await saved()).agendaRouteId).toBe((await saved()).routes[1].id);
    agendaWork.work = true;
    button('Eliminar ruta').click();
    await settle();
    expect(document.body.textContent).toContain('Tendrás que volver a aprobarla en Reservas');
    Array.from(document.querySelectorAll<HTMLButtonElement>('[role=alertdialog] button'))
      .find((b) => b.textContent?.includes('Cancelar'))
      ?.click();
    await settle();
  });

  it('cambia el transporte de un tramo y lo corta o reconecta, con sus km (RN-27, RN-29)', async () => {
    const { el, settle, status, saved } = await setup();
    const leg = (name: string) =>
      Array.from(el.querySelectorAll<HTMLElement>('[data-testid=stop-list] li')).find((li) =>
        li.textContent?.includes(name),
      )!;
    expect(leg('Kioto').querySelector('[data-testid=leg-summary]')?.textContent).toMatch(
      /Auto • \d+ km/,
    );
    leg('Kioto').querySelector<HTMLButtonElement>('[aria-label="Tren"]')!.click();
    await settle();
    expect(status()).toBe('Tramo a Kioto: Tren');
    expect(leg('Kioto').querySelector('[aria-label="Tren"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );

    leg('Seúl').querySelector<HTMLButtonElement>('[aria-label="Cortar el tramo a Seúl"]')!.click();
    await settle();
    expect(leg('Seúl').textContent).toContain('Tramo cortado (sin línea desde Kioto)');
    expect(editingRoute(await saved()).stops[2].connectedFromPrev).toBe(false);
    // RN-29: los km del tramo cortado no cuentan en la ruta.
    expect(el.querySelector('[role=tab]')?.textContent).not.toMatch(/1\.\d{3} km/);

    leg('Seúl')
      .querySelector<HTMLButtonElement>('[aria-label="Reconectar el tramo a Seúl"]')!
      .click();
    await settle();
    expect(editingRoute(await saved()).stops[2].connectedFromPrev).toBe(true);
    // El destino no tiene tramo.
    expect(leg('Tokio').querySelector('[data-testid=leg]')).toBeNull();
  });

  it('«Repetir» vuelve a añadir la ciudad al final (RN-26)', async () => {
    const { byLabel, settle, stopNames, status } = await setup();
    byLabel('Repetir Tokio al final de la ruta').click();
    await settle();
    expect(stopNames()).toEqual(['Tokio', 'Kioto', 'Seúl', 'Tokio']);
    expect(status()).toBe('Tokio añadida de nuevo (Parada #4)');
  });
});

describe('PlannerPage · líneas de ruta (TV1-028)', () => {
  it('pasa al mapa los tramos conectados con el estilo de la ruta; «Ver ruta» los quita', async () => {
    const { el, models, settle, saved } = await setup();
    expect(models.at(-1)?.legs.map((l) => l.tooltip.title)).toEqual([
      'Tokio → Kioto',
      'Kioto → Seúl',
    ]);
    const showRoutes = Array.from(el.querySelectorAll<HTMLLabelElement>('label'))
      .find((l) => l.textContent?.includes('Ver ruta'))!
      .querySelector('input')!;
    showRoutes.click();
    await settle();
    expect(models.at(-1)?.legs).toEqual([]);
    expect((await saved()).routeStyle.showRoutes).toBe(false);
  });

  it('«Ajustar línea» cambia el trazado y el color, y los guarda en el plan', async () => {
    const { el, button, models, settle, saved } = await setup();
    button('Ajustar línea').click();
    await settle();
    expect(button('Ajustar línea').getAttribute('aria-expanded')).toBe('true');
    const selects = el.querySelectorAll<HTMLSelectElement>('#route-style-panel select');
    selects[0].value = 'straight';
    selects[0].dispatchEvent(new Event('change'));
    await settle();
    expect(models.at(-1)?.routeStyle.curveStyle).toBe('straight');

    selects[2].value = 'transport';
    selects[2].dispatchEvent(new Event('change'));
    await settle();
    const plan = await saved();
    expect(plan.routeStyle).toMatchObject({ curveStyle: 'straight', colorMode: 'transport' });
    expect(models.at(-1)?.legs.map((l) => l.color)).toEqual(['#84cc16', '#38bdf8']);
  });

  it('el deslizador previsualiza al arrastrar y guarda al soltar', async () => {
    const { el, button, models, settle, saved } = await setup();
    button('Ajustar línea').click();
    await settle();
    const width = el.querySelector<HTMLInputElement>('#route-style-panel input[type=range]')!;
    width.value = '4';
    width.dispatchEvent(new Event('input'));
    await settle();
    expect(models.at(-1)?.routeStyle.width).toBe(4);
    expect((await saved()).routeStyle.width).toBe(2.2);
    width.dispatchEvent(new Event('change'));
    await settle();
    expect((await saved()).routeStyle.width).toBe(4);
  });
});

describe('PlannerPage · orígenes (TV1-029)', () => {
  it('en modo «Origen», la ciudad buscada se añade como origen y aparece en la tarjeta y el mapa', async () => {
    const { el, type, button, settle, status, origins, models, stopNames } = await setup();
    const originMode = Array.from(el.querySelectorAll<HTMLButtonElement>('[role=radio]')).find(
      (b) => b.textContent?.includes('Origen'),
    )!;
    originMode.click();
    await settle();
    expect(originMode.getAttribute('aria-checked')).toBe('true');
    await type('#city-search', 'mad');
    button('+ Origen').click();
    await settle();
    expect(status()).toBe('Madrid añadido como origen. Asigna quién vive allí.');
    expect(origins.origins.map((o) => o.name)).toEqual(['Madrid']);
    // No es una parada: la ruta sigue igual.
    expect(stopNames()).toEqual(['Tokio', 'Kioto', 'Seúl']);
    expect(el.querySelector('[data-testid=origins-list]')?.textContent).toContain('Madrid');
    // En el mapa, la casa con su línea hasta el destino (Tokio).
    expect(models.at(-1)?.origins).toMatchObject([
      { label: 'Madrid', joinsAt: { lat: 35.68, lon: 139.69 } },
    ]);
  });

  it('M08: guarda dónde se unen, en qué llegan y quién vive en el origen', async () => {
    const { settle, origins, byLabel } = await setup(samplePlan(1), (o) =>
      o.add('' as never, { name: 'Bogotá', countryName: 'Colombia', point: null }),
    );
    byLabel('Editar origen Bogotá').click();
    await settle();
    const dialog = document.querySelector('#origin-form')!;
    const selects = dialog.querySelectorAll<HTMLSelectElement>('select');
    selects[0].value = selects[0].options[2].value; // Se unen en Kioto
    selects[0].dispatchEvent(new Event('change'));
    selects[2].value = 'bus';
    selects[2].dispatchEvent(new Event('change'));
    const ana = Array.from(dialog.querySelectorAll('label')).find((l) =>
      l.textContent?.includes('Ana'),
    )!;
    ana.querySelector('input')!.click();
    // La ventana va en una capa sobre la página, fuera de su elemento.
    document.querySelector<HTMLButtonElement>('button[form=origin-form]')!.click();
    await settle();

    const bogota = origins.origins.find((o) => o.name === 'Bogotá')!;
    expect(bogota.preferences).toMatchObject({ arrivalMode: 'bus' });
    expect(bogota.preferences.joinStopId).not.toBeNull();
    expect(origins.members.find((m) => m.name === 'Ana')?.livesIn).toBe(bogota.id);
  });

  it('«Convertir en origen» pide confirmación, quita la parada y crea el origen', async () => {
    const { byLabel, settle, stopNames, origins } = await setup();
    byLabel('Convertir Tokio en origen').click();
    await settle();
    expect(document.body.textContent).toContain('Kioto será el nuevo destino');
    document.querySelector<HTMLButtonElement>('[data-testid=confirm-dialog-ok]')!.click();
    await settle();
    expect(stopNames()).toEqual(['Kioto', 'Seúl']);
    expect(origins.origins.map((o) => o.name)).toEqual(['Tokio']);
  });

  it('quitar un origen pide confirmación (RN-16)', async () => {
    const { el, settle, origins, byLabel, button, type } = await setup();
    const originMode = Array.from(el.querySelectorAll<HTMLButtonElement>('[role=radio]')).find(
      (b) => b.textContent?.includes('Origen'),
    )!;
    originMode.click();
    await settle();
    await type('#city-search', 'mad');
    button('+ Origen').click();
    await settle();
    byLabel('Quitar origen Madrid').click();
    await settle();
    expect(document.body.textContent).toContain('quedarán sin origen asignado');
    Array.from(document.querySelectorAll<HTMLButtonElement>('[data-testid=confirm-dialog-ok]'))
      .find((b) => b.closest('[role=alertdialog]')?.textContent?.includes('Madrid'))!
      .click();
    await settle();
    expect(origins.origins).toEqual([]);
  });
});

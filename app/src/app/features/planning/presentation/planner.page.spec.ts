import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { provideZard } from '@/shared/core/provider/providezard';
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
      provideZard(),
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
      Array.from(el.querySelectorAll('[data-testid=stop-list] li[data-stop-id]')).map((li) =>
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

describe('PlannerPage · limpieza y mapa sin países pintados', () => {
  it('no pasa países pintados al mapa en Mapa y rutas', async () => {
    const plan = samplePlan(1);
    const { models } = await setup(plan);
    expect([...models.at(-1)!.paintedCountries.keys()]).toEqual([]);
  });

  it('M01: «Limpiar paradas» pide confirmación y vacía las paradas de la ruta en edición', async () => {
    const plan = samplePlan(1);
    const { models, el, settle, saved } = await setup(plan);
    el.querySelector<HTMLButtonElement>('[data-testid=clear-map]')!.click();
    await settle();
    expect(document.body.textContent).toContain('¿Limpiar paradas de la ruta?');
    expect(document.body.textContent).toContain('paradas de la ruta en edición «Ruta 1»');
    document.querySelector<HTMLButtonElement>('[data-testid=confirm-dialog-ok]')!.click();
    await settle();
    const after = await saved();
    expect(after.routes[0]!.stops).toEqual([]);
    expect(models.at(-1)!.stops).toEqual([]);
    expect(el.querySelector('[data-testid=planner-status]')?.textContent).toContain(
      'restablecidos',
    );
  });

  it('M01: sin paradas oculta «Limpiar paradas» y no guarda nada', async () => {
    const { el, plans } = await setup(null);
    expect(el.querySelector('[data-testid=clear-map]')).toBeNull();
    expect(await plans.get(planTripId(9))).toBeNull();
  });
});

describe('PlannerPage · apertura del plan (M1, segunda revisión de S04)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('abre el plan una sola vez aunque el atlas llegue después, sin borrar la búsqueda ni el aviso', async () => {
    const open = vi.spyOn(PlannerStore.prototype, 'open');
    let deliver!: (shapes: readonly CountryShape[]) => void;
    const atlas = new Promise<readonly CountryShape[]>((resolve) => (deliver = resolve));
    const { el, type, settle, status, store } = await setup(null, undefined, () => atlas);
    await type('#city-search', 'mad');
    const results = () => el.querySelector('[data-testid=city-results]')?.textContent ?? '';
    expect(results()).toContain('Madrid');

    deliver(SHAPES);
    await settle();

    expect(open).toHaveBeenCalledTimes(1);
    expect(results()).toContain('Madrid');
    expect(status()).toBe('');
    expect(store.countries()).toHaveLength(3);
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
    // En Mapa y rutas no se pintan países automáticamente al añadir paradas.
    expect(Object.keys(plan.paintedCountries)).toEqual([]);
  });

  it('«Buscar» va al mundo, muestra la atribución de OSM y reconoce el país por geometría', async () => {
    const { geocoder, type, byLabel, button, settle, el, saved } = await setup(null);
    await type('#city-search', 'Rio');
    byLabel('Buscar').click();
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
      name: t.querySelector('span:last-child')?.textContent?.trim(),
      selected: t.getAttribute('aria-selected') === 'true',
      agenda: t.textContent?.includes('Ruta de agenda') ?? false,
    }));

  const clickMenuItem = async (
    el: HTMLElement,
    triggerTestId: string,
    itemText: string,
    settle: () => Promise<void>,
  ) => {
    el.querySelector<HTMLButtonElement>(`[data-testid=${triggerTestId}]`)!.click();
    await settle();
    const item = Array.from(document.querySelectorAll<HTMLElement>('[role=menuitem]')).find((m) =>
      m.textContent?.includes(itemText),
    )!;
    item.click();
    await settle();
  };

  it('crea rutas vacías y copias hasta 3, cambia la que se edita y la de agenda', async () => {
    const { el, settle, status, stopNames, saved } = await setup();
    expect(tabs(el)).toEqual([{ name: 'Ruta 1', selected: true, agenda: true }]);

    await clickMenuItem(el, 'add-route-btn', 'Duplicar ruta actual', settle);
    expect(status()).toBe('Creada «Ruta 1 (copia)» a partir de «Ruta 1»');
    expect(stopNames()).toEqual(['Tokio', 'Kioto', 'Seúl']);

    await clickMenuItem(el, 'add-route-btn', 'Nueva ruta vacía', settle);
    expect(tabs(el).map((t) => t.name)).toEqual(['Ruta 1', 'Ruta 1 (copia)', 'Ruta 2']);
    expect(stopNames()).toEqual([]);
    expect(el.querySelector('[data-testid=add-route-btn]')).toBeNull();

    await clickMenuItem(el, 'route-actions-btn', 'Usar para la Agenda', settle);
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
    const { el, byLabel, settle, saved } = await setup();
    await clickMenuItem(el, 'route-actions-btn', 'Renombrar ruta', settle);
    const input = el.querySelector<HTMLInputElement>('#route-name-inline')!;
    input.value = 'Japón y Corea';
    input.dispatchEvent(new Event('input'));
    byLabel('Guardar nombre').click();
    await settle();
    expect((await saved()).routes[0].name).toBe('Japón y Corea');

    await clickMenuItem(el, 'route-actions-btn', 'Renombrar ruta', settle);
    const input2 = el.querySelector<HTMLInputElement>('#route-name-inline')!;
    input2.value = '   ';
    input2.dispatchEvent(new Event('input'));
    byLabel('Guardar nombre').click();
    await settle();
    expect((await saved()).routes[0].name).toBe('Japón y Corea');
  });

  it('eliminar una ruta pide confirmación (D-21) y la agenda pasa a la que queda', async () => {
    const { el, settle, saved } = await setup();
    await clickMenuItem(el, 'add-route-btn', 'Nueva ruta vacía', settle);
    await clickMenuItem(el, 'route-actions-btn', 'Usar para la Agenda', settle);
    await clickMenuItem(el, 'route-actions-btn', 'Eliminar ruta', settle);
    expect(document.body.textContent).toContain('Es la ruta usada en Reservas, Agenda y Balance');
    document.querySelector<HTMLButtonElement>('[data-testid=confirm-dialog-ok]')!.click();
    await settle();
    const plan = await saved();
    expect(plan.routes.map((r) => r.name)).toEqual(['Ruta 1']);
    expect(plan.agendaRouteId).toBe(plan.routes[0].id);
    expect(tabs(el)).toEqual([{ name: 'Ruta 1', selected: true, agenda: true }]);
  });

  it('D-43: con trabajo en la ruta de agenda, cambiarla pide confirmación', async () => {
    const { el, settle, saved, agendaWork } = await setup();
    await clickMenuItem(el, 'add-route-btn', 'Nueva ruta vacía', settle);
    agendaWork.work = true;
    await clickMenuItem(el, 'route-actions-btn', 'Usar para la Agenda', settle);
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
    const { el, settle, saved, agendaWork } = await setup();
    await clickMenuItem(el, 'add-route-btn', 'Nueva ruta vacía', settle);
    await clickMenuItem(el, 'route-actions-btn', 'Usar para la Agenda', settle);
    expect((await saved()).agendaRouteId).toBe((await saved()).routes[1].id);
    agendaWork.work = true;
    await clickMenuItem(el, 'route-actions-btn', 'Eliminar ruta', settle);
    expect(document.body.textContent).toContain('Tendrás que volver a aprobarla en Reservas');
    Array.from(document.querySelectorAll<HTMLButtonElement>('[role=alertdialog] button'))
      .find((b) => b.textContent?.includes('Cancelar'))
      ?.click();
    await settle();
  });

  it('cambia el transporte de un tramo y lo corta o reconecta, con sus km (RN-27, RN-29)', async () => {
    const { el, settle, status, saved } = await setup();
    const leg = (index: number) => el.querySelectorAll<HTMLElement>('[data-testid=leg]')[index]!;
    expect(leg(0).querySelector('[data-testid=leg-summary]')?.textContent).toMatch(/Tren · \d+ km/);
    leg(0).querySelector<HTMLButtonElement>('[data-testid=leg-pill]')!.click();
    await settle();
    leg(0).querySelector<HTMLButtonElement>('[aria-label="Auto"]')!.click();
    await settle();
    expect(status()).toBe('Tramo a Kioto: Auto');
    expect(leg(0).querySelector('[aria-label="Auto"]')?.getAttribute('aria-pressed')).toBe('true');

    leg(1).querySelector<HTMLButtonElement>('[data-testid=leg-pill]')!.click();
    await settle();
    leg(1).querySelector<HTMLButtonElement>('[aria-label="Cortar el tramo a Seúl"]')!.click();
    await settle();
    expect(leg(1).textContent).toContain('Tramo cortado');
    expect(editingRoute(await saved()).stops[2].connectedFromPrev).toBe(false);
    // RN-29: los km del tramo cortado no cuentan en la ruta.
    expect(el.querySelector('[data-testid=route-summary]')?.textContent).not.toMatch(/1\.\d{3} km/);

    leg(1).querySelector<HTMLButtonElement>('[aria-label="Reconectar el tramo a Seúl"]')!.click();
    await settle();
    expect(editingRoute(await saved()).stops[2].connectedFromPrev).toBe(true);
    // El destino no tiene tramo.
    expect(el.querySelectorAll('[data-testid=leg]').length).toBe(2);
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
    expect(models.at(-1)?.legs.map((l) => l.color)).toEqual(['#14b8a6', '#38bdf8']);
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

describe('PlannerPage · orígenes y chips rápidos (TV1-029)', () => {
  const addOriginWithResident = async (
    o: InMemoryTripOrigins,
    place: { name: string; countryName: string; point: { lat: number; lon: number } },
  ) => {
    const res = await o.add('' as never, place);
    if (!res.ok) throw new Error(res.error.code);
    const originId = res.value.origins.at(-1)!.id;
    await o.update('' as never, originId, null, [o.members[0]!.id]);
  };

  it('muestra siempre los orígenes en el mapa y el toggle «Orígenes» muestra u oculta el resumen', async () => {
    const { el, settle, models } = await setup(samplePlan(1), (o) =>
      addOriginWithResident(o, {
        name: 'Bogotá',
        countryName: 'Colombia',
        point: { lat: 4.71, lon: -74.07 },
      }),
    );
    expect(models.at(-1)?.origins).toMatchObject([{ label: 'Bogotá' }]);
    expect(el.querySelector('[data-testid=map-origins-list]')).not.toBeNull();
    el.querySelector<HTMLButtonElement>('[data-testid=toggle-origins]')!.click();
    await settle();
    expect(models.at(-1)?.origins).toMatchObject([{ label: 'Bogotá' }]);
    expect(el.querySelector('[data-testid=map-origins-list]')).toBeNull();
  });

  it('marca con icono doble color (isOrigin) una parada que coincide con un origen y muestra Local', async () => {
    const { models } = await setup(samplePlan(1), (o) =>
      addOriginWithResident(o, {
        name: 'Tokio',
        countryName: 'Japón',
        point: { lat: 35.68, lon: 139.69 },
      }),
    );
    const tokioStop = models.at(-1)?.stops.find((s) => s.label === 'Tokio');
    expect(tokioStop?.isOrigin).toBe(true);
    expect(models.at(-1)?.origins[0]?.membersSummary).toBe('Ana · Local');
  });

  it('no muestra orígenes huérfanos (sin integrantes asignados) en el mapa, resumen ni paradas', async () => {
    const { el, models } = await setup(samplePlan(1), (o) =>
      o.add('' as never, {
        name: 'Tokio',
        countryName: 'Japón',
        point: { lat: 35.68, lon: 139.69 },
      }),
    );
    expect(models.at(-1)?.origins).toEqual([]);
    expect(el.querySelector('[data-testid=map-origins-strip]')).toBeNull();
    const tokioStop = models.at(-1)?.stops.find((s) => s.label === 'Tokio');
    expect(tokioStop?.isOrigin).toBeUndefined();
  });

  it('al editar Ruta 2 muestra chips rápidos de ciudades de otras rutas y las añade en un toque', async () => {
    const { el, settle, stopNames } = await setup();
    el.querySelector<HTMLButtonElement>('[data-testid=add-route-btn]')!.click();
    await settle();
    Array.from(document.querySelectorAll<HTMLElement>('[role=menuitem]'))
      .find((m) => m.textContent?.includes('Nueva ruta vacía'))!
      .click();
    await settle();
    const chips = el.querySelector('[data-testid=quick-route-chips]')!;
    expect(chips.textContent).toContain('+ Tokio');
    Array.from(chips.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('+ Tokio'))!
      .click();
    await settle();
    expect(stopNames()).toEqual(['Tokio']);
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

  it('al eliminar la parada de destino, conserva la ciudad como origen real para quienes vivían allí', async () => {
    const { byLabel, settle, stopNames, origins, models } = await setup(samplePlan(1), (o) =>
      o.update('' as never, 'destination', null, [o.members[0]!.id]),
    );
    byLabel('Quitar Tokio').click();
    await settle();
    expect(stopNames()).toEqual(['Kioto', 'Seúl']);
    expect(origins.origins.map((o) => o.name)).toEqual(['Tokio']);
    expect(origins.members[0]!.livesIn).toBe(origins.origins[0]!.id);
    expect(models.at(-1)?.origins).toMatchObject([{ label: 'Tokio' }]);
  });
});

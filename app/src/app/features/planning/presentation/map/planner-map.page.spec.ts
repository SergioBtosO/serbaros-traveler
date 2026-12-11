import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { provideZard } from '@/shared/core/provider/providezard';
import { ContextualActionService } from '@/shared/ui/contextual-action.service';
import type { Currency } from '@/shared/kernel/domain/currency';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { RecordingEventPublisher } from '@/shared/kernel/testing/recording-event-publisher';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { AgendaRouteWork, HasAgendaRouteWorkQuery } from '../../application/agenda-route-work';
import { ConvertStopToOrigin } from '../../application/convert-stop-to-origin.use-case';
import { Geocoder, type PlaceCandidate } from '../../application/geocoder';
import { PlanEditor } from '../../application/plan-editor';
import {
  AddRouteStop,
  MoveRouteStop,
  RemoveRouteStop,
  SetLegConnection,
  SetStopNights,
  SetStopTransport,
} from '../../application/route-stop.use-cases';
import {
  CreateRoute,
  DeleteRoute,
  RenameRoute,
  SelectEditingRoute,
  SetAgendaRoute,
} from '../../application/route.use-cases';
import { SearchPlacesQuery } from '../../application/search-places.query';
import { ClearMap, ToggleCountry } from '../../application/toggle-country.use-case';
import { TripOrigins } from '../../application/trip-origins';
import { GetTripPlanQuery } from '../../application/trip-plan.use-cases';
import { UpdateRouteStyle } from '../../application/update-route-style.use-case';
import type { TripPlan } from '../../domain/trip-plan';
import { PlannerStore } from '../planner.store';
import { InMemoryTripOrigins } from '../../testing/in-memory-trip-origins';
import { InMemoryTripPlanRepository } from '../../testing/in-memory-trip-plan-repository';
import { StubPlanTripReader } from '../../testing/stub-plan-trip-reader';
import { planTripId, samplePlan } from '../../testing/trip-plan-fixtures';
import type { MapViewModel } from './map-view-model';
import { PlannerMapPage } from './planner-map.page';
import { WORLD_ATLAS_LOADER, type CountryShape } from './world-atlas';
import { WORLD_MAP_RENDERER, type WorldMapRenderer } from './world-map-renderer';
import { WorldMapComponent } from './world-map.component';

const SHAPES: CountryShape[] = [
  {
    key: '392',
    nameEn: 'Japan',
    feature: {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-2, -2],
            [-2, 2],
            [2, 2],
            [2, -2],
            [-2, -2],
          ],
        ],
      },
    },
  },
];

class EmptyGeocoder extends Geocoder {
  async search(): Promise<readonly PlaceCandidate[]> {
    return [];
  }
}

class NoAgendaWork extends AgendaRouteWork {
  async hasWork(): Promise<boolean> {
    return false;
  }
}

async function setup(
  plan: TripPlan | null = samplePlan(1),
  prepare?: (origins: InMemoryTripOrigins) => unknown,
) {
  const tripId = plan?.tripId ?? planTripId(9);
  const plans = new InMemoryTripPlanRepository(plan ? [plan] : []);
  const editor = new PlanEditor(
    plans,
    new StubPlanTripReader(new Map([[tripId, 'EUR' as Currency]])),
    new SequentialIdGenerator(),
    new FixedClock(),
  );
  const origins = new InMemoryTripOrigins([{ name: 'Ana' }, { name: 'Luis' }]);
  await prepare?.(origins);
  const tx: TransactionRunner = { run: (work) => work() };
  const events = new RecordingEventPublisher();
  const models: MapViewModel[] = [];
  const focused: { lat: number; lon: number }[] = [];
  const renderer: WorldMapRenderer = {
    mount: () => undefined,
    render: (model) => void models.push(model),
    resize: () => undefined,
    zoomBy: () => undefined,
    resetView: () => undefined,
    focusOn: (point) => void focused.push({ lat: point.lat, lon: point.lon }),
    destroy: () => undefined,
  };
  TestBed.configureTestingModule({
    imports: [PlannerMapPage],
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
      {
        provide: HasAgendaRouteWorkQuery,
        useValue: new HasAgendaRouteWorkQuery(new NoAgendaWork()),
      },
      { provide: UpdateRouteStyle, useValue: new UpdateRouteStyle(editor) },
      { provide: TripOrigins, useValue: origins },
      { provide: ConvertStopToOrigin, useValue: new ConvertStopToOrigin(editor, origins, tx) },
      { provide: SearchPlacesQuery, useValue: new SearchPlacesQuery(new EmptyGeocoder()) },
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
  const fixture = TestBed.createComponent(PlannerMapPage);
  const el = fixture.nativeElement as HTMLElement;
  // Cada vuelta espera un frame: la página mide y monta el mapa en `requestAnimationFrame`, y en
  // jsdom los frames van a ~16 ms, más lentos que `setTimeout(0)` en una máquina de CI.
  const settle = async () => {
    for (let i = 0; i < 8; i++) {
      fixture.detectChanges();
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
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
  return {
    el,
    fixture,
    models,
    focused,
    settle,
    button,
    byLabel,
    store: fixture.debugElement.injector.get(PlannerStore),
    saved: async () => (await plans.get(tripId))!,
  };
}

describe('PlannerMapPage · pestaña Mapa', () => {
  it('muestra las paradas de la ruta y no pinta países ni ofrece el pincel (solo en Estadísticas)', async () => {
    const { el, models } = await setup(samplePlan(1));
    // El plan tiene Japón y Corea del Sur pintados (RN-30), pero este mapa no los colorea.
    expect(models.at(-1)!.paintedCountries.size).toBe(0);
    expect(models.at(-1)!.stops.map((s) => s.label)).toEqual(['Tokio', 'Kioto', 'Seúl']);
    expect(el.querySelector('[data-testid=brush-palette-trigger]')).toBeNull();
    expect(el.querySelector('[data-testid=toggle-country-list]')).toBeNull();
  });

  it('la pestaña «Orígenes» del panel los lista y su casilla los quita del mapa', async () => {
    const { el, settle, models, focused, byLabel } = await setup(samplePlan(1), async (o) => {
      const res = await o.add('' as never, {
        name: 'Bogotá',
        countryName: 'Colombia',
        point: { lat: 4.71, lon: -74.07 },
      });
      if (!res.ok) throw new Error(res.error.code);
      const originId = res.value.origins.at(-1)!.id;
      await o.update('' as never, originId, null, [o.members[0]!.id]);
    });
    expect(models.at(-1)?.origins).toMatchObject([{ label: 'Bogotá' }]);
    const tab = el.querySelector<HTMLButtonElement>('#map-panel-tab-origins')!;
    expect(tab.textContent).toContain('Orígenes (1)');
    tab.click();
    await settle();
    expect(tab.getAttribute('aria-selected')).toBe('true');
    const list = el.querySelector('[data-testid=map-origins-list]')!;
    expect(list.textContent).toContain('Bogotá');
    list.querySelector<HTMLButtonElement>('button')!.click();
    await settle();
    expect(focused.at(-1)).toEqual({ lat: 4.71, lon: -74.07 });

    el.querySelector<HTMLInputElement>('[data-testid=map-show-origins]')!.click();
    await settle();
    expect(models.at(-1)?.origins).toEqual([]);
    expect(byLabel('Paradas y orígenes').getAttribute('role')).toBe('tablist');
  });

  it('no muestra orígenes huérfanos en el panel', async () => {
    const { el, models } = await setup(samplePlan(1), (o) =>
      o.add('' as never, {
        name: 'Tokio',
        countryName: 'Japón',
        point: { lat: 35.68, lon: 139.69 },
      }),
    );
    expect(models.at(-1)?.origins).toEqual([]);
    expect(el.querySelector('#map-panel-tab-origins')?.textContent).toContain('Orígenes (0)');
  });
});

describe('PlannerMapPage · panel de paradas', () => {
  it('lista las paradas con su número y sus noches, y al tocar una centra el mapa en ella', async () => {
    const { el, settle, focused, byLabel } = await setup(samplePlan(1));
    const rows = Array.from(el.querySelectorAll('[data-testid=map-stop-list] li'));
    expect(rows.map((li) => li.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      '1Tokio 0',
      '2Kioto 2',
      '3Seúl 2',
    ]);
    expect(rows[1].querySelector('[data-testid=map-stop-nights] ng-icon')).not.toBeNull();
    const kyoto = byLabel('Centrar el mapa en Kioto (parada 2, 2 noches)');
    kyoto.click();
    await settle();
    expect(focused).toHaveLength(1);
    expect(kyoto.getAttribute('aria-current')).toBe('true');
  });

  it('la casilla «Ver paradas en el mapa» quita y devuelve los pines', async () => {
    const { el, settle, models } = await setup(samplePlan(1));
    const check = el.querySelector<HTMLInputElement>('[data-testid=map-show-stops]')!;
    check.click();
    await settle();
    expect(models.at(-1)!.stops).toEqual([]);
    check.click();
    await settle();
    expect(models.at(-1)!.stops).toHaveLength(3);
  });

  it('cambia de tamaño: mapa completo (solo la cabecera), medio y completo', async () => {
    const { el, settle, byLabel } = await setup(samplePlan(1));
    const panel = el.querySelector('[data-testid=map-panel]')!;
    expect(panel.getAttribute('data-size')).toBe('half');
    byLabel('Ver el mapa completo').click();
    await settle();
    expect(panel.getAttribute('data-size')).toBe('map');
    expect(el.querySelector('[data-testid=map-stop-list]')).toBeNull();
    expect(byLabel('Ver el mapa completo').getAttribute('aria-pressed')).toBe('true');
    byLabel('Panel a pantalla completa').click();
    await settle();
    expect(panel.getAttribute('data-size')).toBe('full');
    // El tirador recorre los tamaños: completo → mapa → medio.
    byLabel('Cambiar el tamaño del panel').click();
    await settle();
    expect(panel.getAttribute('data-size')).toBe('map');
    byLabel('Cambiar el tamaño del panel').click();
    await settle();
    expect(panel.getAttribute('data-size')).toBe('half');
  });
});

describe('PlannerMapPage · dock y selector de rutas', () => {
  it('pone en el dock los botones de mapa, media pantalla y lista, y los quita al salir', async () => {
    const { el, fixture, settle } = await setup(samplePlan(1));
    const dock = TestBed.inject(ContextualActionService);
    const toggles = dock.dockToggles()!;
    expect(toggles.options.map((o) => o.label)).toEqual([
      'Ver el mapa completo',
      'Panel a media pantalla',
      'Panel a pantalla completa',
    ]);
    expect(toggles.selected()).toBe('half');
    toggles.select('full');
    await settle();
    expect(el.querySelector('[data-testid=map-panel]')?.getAttribute('data-size')).toBe('full');
    fixture.destroy();
    expect(dock.dockToggles()).toBeNull();
  });

  it('las rutas van en la cabecera del panel, también recogido; Paradas y Orígenes, al abrirlo', async () => {
    const { el, settle, byLabel } = await setup(samplePlan(1));
    const panel = el.querySelector('[data-testid=map-panel]')!;
    expect(el.querySelectorAll('[data-testid=route-picker]')).toHaveLength(1);
    byLabel('Ver el mapa completo').click();
    await settle();
    expect(panel.querySelector('[data-testid=route-picker]')).not.toBeNull();
    expect(panel.querySelector('#map-panel-tab-stops')).toBeNull();
    byLabel('Panel a media pantalla').click();
    await settle();
    expect(panel.querySelector('#map-panel-tab-stops')).not.toBeNull();
  });
});

describe('PlannerMapPage · líneas de ruta sobre el mapa (TV1-028)', () => {
  it('«Ver ruta» quita los tramos y lo guarda en el plan', async () => {
    const { el, store, settle, saved } = await setup();
    expect(store.mapLegs().map((l) => l.tooltip.title)).toEqual(['Tokio → Kioto', 'Kioto → Seúl']);
    expect(
      el.querySelector('[data-testid=map-panel] [data-testid=map-route-style]'),
    ).not.toBeNull();
    const showRoutes = Array.from(
      el.querySelectorAll<HTMLLabelElement>('[data-testid=map-route-style] label'),
    )
      .find((l) => l.textContent?.includes('Ver ruta'))!
      .querySelector('input')!;
    showRoutes.click();
    await settle();
    expect(store.mapLegs()).toEqual([]);
    expect((await saved()).routeStyle.showRoutes).toBe(false);
  });

  it('«Ajustar línea» cambia el trazado y el color, y los guarda en el plan', async () => {
    const { el, button, store, settle, saved } = await setup();
    button('Ajustar línea').click();
    await settle();
    expect(button('Ajustar línea').getAttribute('aria-expanded')).toBe('true');
    const selects = el.querySelectorAll<HTMLSelectElement>('#route-style-panel select');
    selects[0].value = 'straight';
    selects[0].dispatchEvent(new Event('change'));
    await settle();
    expect(store.mapRouteStyle().curveStyle).toBe('straight');

    selects[2].value = 'transport';
    selects[2].dispatchEvent(new Event('change'));
    await settle();
    const plan = await saved();
    expect(plan.routeStyle).toMatchObject({ curveStyle: 'straight', colorMode: 'transport' });
    expect(store.mapLegs().map((l) => l.color)).toEqual(['#f97316', '#38bdf8']);
  });

  it('el deslizador previsualiza al arrastrar y guarda al soltar', async () => {
    const { el, button, store, settle, saved } = await setup();
    button('Ajustar línea').click();
    await settle();
    const width = el.querySelector<HTMLInputElement>('#route-style-panel input[type=range]')!;
    width.value = '4';
    width.dispatchEvent(new Event('input'));
    await settle();
    expect(store.mapRouteStyle().width).toBe(4);
    expect((await saved()).routeStyle.width).toBe(2.2);
    width.dispatchEvent(new Event('change'));
    await settle();
    expect((await saved()).routeStyle.width).toBe(4);
  });
});

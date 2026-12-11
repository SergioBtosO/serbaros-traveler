import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { provideZard } from '@/shared/core/provider/providezard';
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
  const renderer: WorldMapRenderer = {
    mount: () => undefined,
    render: (model) => void models.push(model),
    resize: () => undefined,
    zoomBy: () => undefined,
    resetView: () => undefined,
    focusOn: () => undefined,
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
  const settle = async () => {
    for (let i = 0; i < 8; i++) {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await fixture.whenStable();
    }
  };
  await settle();
  return { el, models, settle };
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

  it('muestra siempre los orígenes en el mapa y el toggle «Orígenes» muestra u oculta el resumen', async () => {
    const { el, settle, models } = await setup(samplePlan(1), async (o) => {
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
    expect(el.querySelector('[data-testid=map-origins-list]')).not.toBeNull();
    el.querySelector<HTMLButtonElement>('[data-testid=toggle-origins]')!.click();
    await settle();
    expect(models.at(-1)?.origins).toMatchObject([{ label: 'Bogotá' }]);
    expect(el.querySelector('[data-testid=map-origins-list]')).toBeNull();
  });

  it('no muestra orígenes huérfanos en la tira de orígenes', async () => {
    const { el, models } = await setup(samplePlan(1), (o) =>
      o.add('' as never, {
        name: 'Tokio',
        countryName: 'Japón',
        point: { lat: 35.68, lon: 139.69 },
      }),
    );
    expect(models.at(-1)?.origins).toEqual([]);
    expect(el.querySelector('[data-testid=map-origins-strip]')).toBeNull();
  });
});

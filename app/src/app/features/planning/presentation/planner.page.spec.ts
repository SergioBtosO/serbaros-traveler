import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { GetTripPlanQuery } from '../application/trip-plan.use-cases';
import type { TripPlan } from '../domain/trip-plan';
import { samplePlan } from '../testing/trip-plan-fixtures';
import { WORLD_ATLAS_LOADER } from './map/world-atlas';
import { WORLD_MAP_RENDERER, type WorldMapRenderer } from './map/world-map-renderer';
import { WorldMapComponent } from './map/world-map.component';
import { paintedColors, PlannerPage } from './planner.page';

describe('paintedColors', () => {
  it('sin plan, no hay países pintados', () => {
    expect(paintedColors(null).size).toBe(0);
  });

  it('convierte los países pintados del plan en clave → color', () => {
    const plan = samplePlan(1);
    const colors = paintedColors(plan);
    expect(colors.size).toBe(Object.keys(plan.paintedCountries).length);
    for (const [key, country] of Object.entries(plan.paintedCountries))
      expect(colors.get(key)).toBe(country.color);
  });
});

describe('PlannerPage (TV1-025)', () => {
  it('lee el plan del viaje de la ruta padre y pasa sus países al mapa', async () => {
    const plan = samplePlan(1);
    const asked: string[] = [];
    const params = new BehaviorSubject(convertToParamMap({ tripId: plan.tripId }));
    const models: unknown[] = [];
    const renderer: WorldMapRenderer = {
      mount: () => undefined,
      render: (model) => void models.push(model),
      resize: () => undefined,
      zoomBy: () => undefined,
      resetView: () => undefined,
      destroy: () => undefined,
    };
    TestBed.configureTestingModule({
      imports: [PlannerPage],
      providers: [
        {
          provide: GetTripPlanQuery,
          useValue: {
            execute: (id: string): Promise<TripPlan | null> => {
              asked.push(id);
              return Promise.resolve(plan);
            },
          },
        },
        { provide: ActivatedRoute, useValue: { parent: { paramMap: params } } },
        { provide: WORLD_ATLAS_LOADER, useValue: () => Promise.resolve([]) },
      ],
    });
    TestBed.overrideComponent(WorldMapComponent, {
      set: { providers: [{ provide: WORLD_MAP_RENDERER, useValue: () => renderer }] },
    });
    const fixture = TestBed.createComponent(PlannerPage);
    for (let i = 0; i < 6; i++) {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await fixture.whenStable();
    }
    expect(asked).toEqual([plan.tripId]);
    const last = models.at(-1) as { paintedCountries: ReadonlyMap<string, string> };
    expect([...last.paintedCountries]).toEqual([...paintedColors(plan)]);
  });
});

import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { ok, err, type Result } from '@/shared/kernel/domain/result';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type {
  ToggleCountry,
  ToggleCountryInput,
  ToggleCountryResult,
} from '../application/toggle-country.use-case';
import { ToggleCountry as ToggleCountryToken } from '../application/toggle-country.use-case';
import { GetTripPlanQuery } from '../application/trip-plan.use-cases';
import { togglePaintedCountry, type PaintedCountries } from '../domain/painted-country';
import type { TripPlan } from '../domain/trip-plan';
import { samplePlan } from '../testing/trip-plan-fixtures';
import type { MapViewModel } from './map/map-view-model';
import { WORLD_ATLAS_LOADER, type CountryShape } from './map/world-atlas';
import {
  WORLD_MAP_RENDERER,
  type WorldMapCallbacks,
  type WorldMapRenderer,
} from './map/world-map-renderer';
import { WorldMapComponent } from './map/world-map.component';
import { PlannerPage } from './planner.page';

const shape = (key: string, nameEn: string): CountryShape => ({
  key,
  nameEn,
  feature: { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [0, 0] } },
});
/** Tres países del atlas, en inglés y desordenados: la lista los muestra en español y por orden. */
const SHAPES = [shape('724', 'Spain'), shape('076', 'Brazil'), shape('392', 'Japan')];

/** Doble de ToggleCountry que aplica la regla real del dominio sobre un estado en memoria. */
class FakeToggleCountry {
  painted: PaintedCountries = {};
  readonly calls: ToggleCountryInput[] = [];
  failWith: DomainError | null = null;

  async execute(input: ToggleCountryInput): Promise<Result<ToggleCountryResult, DomainError>> {
    this.calls.push(input);
    if (this.failWith) return err(this.failWith);
    const toggled = togglePaintedCountry(this.painted, input.country, input.brush);
    this.painted = toggled.countries;
    return ok({ outcome: toggled.outcome, paintedCountries: toggled.countries });
  }
}

async function setup(plan: TripPlan | null = samplePlan(1)) {
  const paint = new FakeToggleCountry();
  paint.painted = plan?.paintedCountries ?? {};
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
  const tripId = plan?.tripId ?? '00000000-0000-4000-8000-000000010009';
  TestBed.configureTestingModule({
    imports: [PlannerPage],
    providers: [
      { provide: GetTripPlanQuery, useValue: { execute: () => Promise.resolve(plan) } },
      { provide: ToggleCountryToken, useValue: paint as unknown as ToggleCountry },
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
    for (let i = 0; i < 6; i++) {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await fixture.whenStable();
    }
  };
  await settle();
  const listButton = (key: string) =>
    el.querySelector<HTMLButtonElement>(`[data-country-key="${key}"]`)!;
  const button = (text: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(text),
    )!;
  return {
    fixture,
    el,
    paint,
    models,
    settle,
    listButton,
    button,
    mapCallbacks: () => callbacks,
    status: () => el.querySelector('[data-testid=planner-status]')?.textContent?.trim(),
  };
}

describe('PlannerPage (TV1-025, TV1-027)', () => {
  it('pasa al mapa los países pintados del plan y lista los del atlas en español, por orden', async () => {
    const plan = samplePlan(1);
    const { models, el } = await setup(plan);
    const last = models.at(-1)!;
    expect([...last.paintedCountries.keys()].sort()).toEqual(
      Object.keys(plan.paintedCountries).sort(),
    );
    const names = Array.from(el.querySelectorAll('[data-country-key]')).map((b) =>
      b.querySelector('.truncate')?.textContent?.trim(),
    );
    expect(names).toEqual(['Brasil', 'España', 'Japón']);
    // RN-32: el % se calcula sobre los países del atlas (aquí, 3).
    expect(el.querySelector('[data-testid=country-stats]')?.textContent).toContain('de 3 países');
  });

  it('pintar desde la lista usa el pincel, el nombre en español y avisa del cambio', async () => {
    const { paint, listButton, settle, status } = await setup();
    listButton('724').click();
    await settle();
    expect(paint.calls.at(-1)).toMatchObject({
      country: { key: '724', nameEs: 'España', nameEn: 'Spain' },
      brush: { category: 'visited', color: '#10b981' },
    });
    expect(status()).toBe('España pintado como Visitado');
    expect(listButton('724').textContent).toContain('Visitado');

    listButton('724').click();
    await settle();
    expect(status()).toBe('España desmarcado');
    expect(listButton('724').textContent).toContain('Sin pintar');
  });

  it('el pincel elegido pinta con su categoría, también con color personalizado, y recolorea', async () => {
    const { paint, listButton, button, settle, status, el } = await setup();
    button('Favorito').click();
    await settle();
    expect(button('Favorito').getAttribute('aria-pressed')).toBe('true');
    listButton('076').click();
    await settle();
    expect(paint.calls.at(-1)?.brush).toEqual({ category: 'favorite', color: '#f43f5e' });

    const picker = el.querySelector<HTMLInputElement>('[data-testid=brush-custom-color]')!;
    picker.value = '#123456';
    picker.dispatchEvent(new Event('input'));
    await settle();
    listButton('076').click();
    await settle();
    expect(paint.calls.at(-1)?.brush).toEqual({ category: 'custom', color: '#123456' });
    expect(status()).toBe('Brasil actualizado como Personalizado');
  });

  it('tocar un país en el mapa lo pinta igual que la lista', async () => {
    const { paint, mapCallbacks, settle, status } = await setup();
    mapCallbacks()?.countryClicked('076');
    await settle();
    expect(paint.calls.at(-1)?.country.nameEs).toBe('Brasil');
    expect(status()).toBe('Brasil pintado como Visitado');
  });

  it('busca sin tildes ni mayúsculas, en español o en inglés, y filtra los pintados', async () => {
    const { el, button, listButton, settle } = await setup(null);
    const search = el.querySelector<HTMLInputElement>('#country-search')!;
    const keys = () =>
      Array.from(el.querySelectorAll('[data-country-key]')).map((b) =>
        b.getAttribute('data-country-key'),
      );
    search.value = 'japon';
    search.dispatchEvent(new Event('input'));
    await settle();
    expect(keys()).toEqual(['392']);
    search.value = 'SPAIN';
    search.dispatchEvent(new Event('input'));
    await settle();
    expect(keys()).toEqual(['724']);

    search.value = '';
    search.dispatchEvent(new Event('input'));
    await settle();
    listButton('076').click();
    await settle();
    button('Pintados').click();
    await settle();
    expect(keys()).toEqual(['076']);
    expect(button('Pintados').textContent).toContain('(1)');
  });

  it('si no se puede guardar, lo dice y no cambia la lista', async () => {
    const { paint, listButton, settle, el } = await setup(null);
    paint.failWith = domainError('PLAN_NOT_PERSISTED', 'cuota');
    listButton('724').click();
    await settle();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se pudo guardar');
    expect(listButton('724').textContent).toContain('Sin pintar');
  });
});

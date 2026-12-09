import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { Money } from '@/shared/kernel/domain/money';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import {
  GetBudgetContextQuery,
  ResetCustomRates,
  SetBudgetSettings,
  SetCustomRate,
} from '../../application/budget.use-cases';
import { PlanEditor } from '../../application/plan-editor';
import type { TripBudgetContext } from '../../application/plan-trip-reader';
import { TravelRateCatalog } from '../../application/travel-rate-catalog';
import { GetTripPlanQuery } from '../../application/trip-plan.use-cases';
import type { LegRates, StopRates } from '../../domain/budget-estimate';
import type { BudgetTier } from '../../domain/plan-settings';
import type { Place } from '../../domain/stop';
import { editingRoute, type TripPlan } from '../../domain/trip-plan';
import { InMemoryTripPlanRepository } from '../../testing/in-memory-trip-plan-repository';
import { StubPlanTripReader } from '../../testing/stub-plan-trip-reader';
import { planTripId, samplePlan, stopId } from '../../testing/trip-plan-fixtures';
import { BudgetPage } from './budget.page';

const eur = (amount: number): Money => ({ amountMinor: amount * 100, currency: 'EUR' });

/** 100 €/noche (200 en Confort), 30 €/día y 50 € por tramo. */
class FixedRateCatalog extends TravelRateCatalog {
  readonly version = 'prueba-1';
  stopRates(place: Place, tier: BudgetTier): StopRates {
    return {
      lodging: eur(tier === 'comfort' ? 200 : 100),
      food: eur(30),
      note: place.name === 'Kioto' ? 'Cerca de Gion' : null,
    };
  }
  legRates(): LegRates {
    return { cost: eur(50), km: 370, description: 'Tren bala' };
  }
}

async function setup(
  plan: TripPlan | null = samplePlan(1),
  context: TripBudgetContext | null = null,
) {
  const tripId = plan?.tripId ?? planTripId(9);
  const plans = new InMemoryTripPlanRepository(plan ? [plan] : []);
  const reader = new StubPlanTripReader(
    new Map([[tripId, 'EUR' as Currency]]),
    context ? new Map([[tripId, context]]) : new Map(),
  );
  const editor = new PlanEditor(plans, reader, new SequentialIdGenerator(), new FixedClock());
  const paramMap = convertToParamMap({ tripId });
  TestBed.configureTestingModule({
    imports: [BudgetPage],
    providers: [
      provideRouter([]),
      { provide: GetTripPlanQuery, useValue: new GetTripPlanQuery(plans) },
      { provide: GetBudgetContextQuery, useValue: new GetBudgetContextQuery(reader) },
      { provide: TravelRateCatalog, useValue: new FixedRateCatalog() },
      { provide: SetBudgetSettings, useValue: new SetBudgetSettings(editor) },
      { provide: SetCustomRate, useValue: new SetCustomRate(editor) },
      { provide: ResetCustomRates, useValue: new ResetCustomRates(editor) },
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: new BehaviorSubject(convertToParamMap({})),
          pathFromRoot: [{ snapshot: { paramMap } }],
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(BudgetPage);
  const el = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    for (let i = 0; i < 6; i++) {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await fixture.whenStable();
    }
  };
  await settle();
  const text = (testId: string) =>
    el.querySelector(`[data-testid="${testId}"]`)?.textContent?.replace(/\s+/g, ' ').trim();
  const stored = async () => (await plans.get(tripId))!;
  const type = async (label: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
    input.value = value;
    input.dispatchEvent(new Event('change'));
    await settle();
  };
  return { el, settle, text, stored, type };
}

describe('BudgetPage (TV1-030, P13)', () => {
  it('resume por persona la ruta en edición: hospedaje, comida con el día extra y tramos', async () => {
    const { text, el } = await setup();
    // Tokio (0 n) → Kioto (2 n) → Seúl (2 n).
    expect(text('budget-lodging')).toBe('400,00 €');
    expect(text('budget-food')).toBe('150,00 €');
    expect(text('budget-transport')).toBe('100,00 €');
    expect(text('budget-total')).toBe('650,00 €');
    expect(el.textContent).toContain('Hospedaje (4n)');
    expect(el.textContent).toContain('Comida (5d)');
    expect(el.textContent).toContain('2 tramos');
    expect(el.textContent).toContain('Cerca de Gion');
    expect(el.querySelectorAll('[data-testid^="budget-stop-"]')).toHaveLength(3);
    // El destino no tiene tramo de llegada.
    expect(el.querySelector('input[aria-label="Tramo hasta Tokio"]')).toBeNull();
  });

  it('cambia el estilo y la moneda y lo guarda en el plan', async () => {
    const { el, settle, text, stored } = await setup();
    const comfort = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Confort',
    )!;
    comfort.click();
    await settle();
    expect(comfort.getAttribute('aria-pressed')).toBe('true');
    expect(text('budget-total')).toBe('1.050,00 €');

    const select = el.querySelector<HTMLSelectElement>(
      'select[aria-label="Moneda del presupuesto"]',
    )!;
    select.value = 'USD';
    select.dispatchEvent(new Event('change'));
    await settle();
    expect((await stored()).budget).toEqual({ tier: 'comfort', displayCurrency: 'USD' });
    // 1050 € × 1,08.
    expect(text('budget-total')).toBe('1.134,00 US$');
  });

  it('una tarifa escrita se guarda en la moneda del presupuesto (D-13); vacía vuelve a la orientativa', async () => {
    const { text, stored, type, el, settle } = await setup();
    const rates = async (n: number) =>
      editingRoute(await stored()).stops.find((s) => s.id === stopId(n))!.customRates;
    await type('Hotel por noche en Kioto', '60');
    expect(await rates(11)).toEqual({ lodging: eur(60) });
    expect(text('budget-lodging')).toBe('320,00 €');

    // El tramo Kioto → Seúl es de la parada de llegada; 0 es una tarifa válida.
    await type('Tramo hasta Seúl', '0');
    expect(await rates(12)).toEqual({ leg: eur(0) });
    expect(text('budget-transport')).toBe('50,00 €');

    await type('Hotel por noche en Kioto', '');
    expect(await rates(11)).toEqual({});

    await type('Comida por día en Kioto', '-5');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('importe válido');

    const reset = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Restablecer',
    )!;
    expect(reset.disabled).toBe(false);
    reset.click();
    await settle();
    expect(
      editingRoute(await stored()).stops.every((s) => Object.keys(s.customRates).length === 0),
    ).toBe(true);
    expect(text('budget-total')).toBe('650,00 €');
  });

  it('total del grupo y meta de grupo con las personas efectivas (D-01, PRE-03)', async () => {
    const { text, el } = await setup(samplePlan(1), {
      headcount: { count: 3, basis: 'confirmed' },
      goal: { scope: 'group', amount: { amountMinor: 324000, currency: 'USD' } },
    });
    expect(el.textContent).toContain('Total grupo (3 confirmados)');
    // 650 € × 3.
    expect(text('budget-group-total')).toBe('1.950,00 €');
    expect(text('budget-goal-label')).toBe('Meta del grupo (3 pers.)');
    expect(text('budget-goal-values')).toBe('1.950,00 € / 3.000,00 € (65 %)');
    expect(text('budget-goal-note')).toContain('Disponible dentro de tu meta: 1.050,00 €');
    const bar = el.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute('aria-valuenow')).toBe('65');
    expect(bar.firstElementChild?.className).toContain('bg-cyan-500');
    expect(el.querySelector('a[href*="editar-viaje"]')).not.toBeNull();
  });

  it('meta por persona excedida y grupo por el mínimo del viaje', async () => {
    const { text, el } = await setup(samplePlan(1), {
      headcount: { count: 2, basis: 'minimum' },
      goal: { scope: 'person', amount: { amountMinor: 60000, currency: 'EUR' } },
    });
    expect(el.textContent).toContain('Total grupo (mín. 2 pers.)');
    expect(text('budget-goal-label')).toBe('Meta por persona');
    expect(text('budget-goal-values')).toBe('650,00 € / 600,00 € (108 %)');
    expect(text('budget-goal-note')).toContain('Excede tu meta estimada por 50,00 €');
    expect(el.querySelector('[role="progressbar"]')?.firstElementChild?.className).toContain(
      'bg-rose-500',
    );
  });

  it('sin meta, invita a definirla; sin datos del viaje, no muestra el grupo', async () => {
    const withoutGoal = await setup(samplePlan(1), {
      headcount: { count: 1, basis: 'registered' },
      goal: null,
    });
    expect(withoutGoal.el.textContent).toContain('Total grupo (1 viajero)');
    expect(withoutGoal.text('budget-goal-empty')).toContain('Sin meta de presupuesto');
    TestBed.resetTestingModule();
    const unknown = await setup();
    expect(unknown.el.querySelector('[data-testid="budget-group"]')).toBeNull();
    expect(unknown.el.querySelector('[data-testid="budget-goal"]')).toBeNull();
  });

  it('sin plan, avisa de que el viaje no existe', async () => {
    const { el } = await setup(null);
    expect(el.textContent).toContain('Este viaje ya no existe');
  });
});

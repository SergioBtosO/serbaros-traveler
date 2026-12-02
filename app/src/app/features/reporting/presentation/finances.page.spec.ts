import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Instant } from '@/shared/kernel/domain/time';
import type { TripMetrics } from '../domain/dashboard-summary';
import type { LoadState } from './dashboard.store';
import { DashboardStore } from './dashboard.store';
import { FinancesPage } from './finances.page';

const NBSP = ' ';

function metrics(overrides: Partial<TripMetrics>): TripMetrics {
  return {
    id: 't1',
    title: 'Roma',
    startDate: null,
    endDate: null,
    updatedAt: '2026-11-25T10:00:00.000Z' as Instant,
    countryIds: [],
    stops: 0,
    nights: 0,
    distanceKm: 0,
    travelers: 2,
    membersMin: 2,
    membersMax: 8,
    effectivePeople: 2,
    currency: 'EUR',
    perPersonEurCents: 0,
    groupTotalEurCents: 0,
    actualSpentEurCents: 0,
    ...overrides,
  };
}

/** Doble del store: solo lo que lee la página. */
class FakeStore {
  readonly state = signal<LoadState>('ready');
  readonly trips = signal<readonly TripMetrics[]>([]);
  loads = 0;
  load(): Promise<void> {
    this.loads++;
    return Promise.resolve();
  }
}

async function render(trips: readonly TripMetrics[]) {
  const store = new FakeStore();
  store.trips.set(trips);
  TestBed.configureTestingModule({
    imports: [FinancesPage],
    providers: [provideRouter([]), { provide: DashboardStore, useValue: store }],
  });
  const fixture = TestBed.createComponent(FinancesPage);
  fixture.detectChanges();
  await fixture.whenStable();
  return { fixture, store, el: fixture.nativeElement as HTMLElement };
}

describe('FinancesPage (P04)', () => {
  it('sin viajes muestra el estado vacío del legacy', async () => {
    const { el, store } = await render([]);
    expect(store.loads).toBe(1);
    expect(el.textContent).toContain('Aún no hay presupuestos');
    expect(el.querySelector('[data-testid="finances-table"]')).toBeNull();
  });

  it('muestra totales y una fila por viaje con la forma compacta de D-50', async () => {
    const { el } = await render([
      metrics({
        id: 'a',
        title: 'Roma',
        effectivePeople: 3,
        perPersonEurCents: 29_000,
        groupTotalEurCents: 87_000,
        actualSpentEurCents: 12_550,
      }),
    ]);
    const kpis = el.querySelector('[data-testid="finances-kpis"]')!.textContent!;
    expect(kpis).toContain(`870${NBSP}€`);
    expect(kpis).toContain(`Por persona: 290${NBSP}€`);
    expect(kpis).toContain(`126${NBSP}€`);
    const row = el.querySelector('[data-testid="finances-table"] tbody tr')!;
    expect(row.textContent).toContain('Roma');
    expect(row.textContent).toContain('3 pers.');
    expect(row.querySelector('a[aria-label="Presupuesto de Roma"]')!.getAttribute('href')).toBe(
      '/viajes/a/planificador/presupuesto',
    );
    expect(row.querySelector('a[aria-label="Balance de Roma"]')!.getAttribute('href')).toBe(
      '/viajes/a/balance',
    );
  });

  it('cambia la moneda de visualización con la tabla de referencia', async () => {
    const { el, fixture } = await render([
      metrics({ perPersonEurCents: 10_000, groupTotalEurCents: 20_000 }),
    ]);
    const select = el.querySelector<HTMLSelectElement>('[data-testid="finances-currency"]')!;
    select.value = 'USD';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    // 200 € × 1,08 = 216 US$.
    expect(el.querySelector('[data-testid="finances-kpis"]')!.textContent).toContain(
      `216${NBSP}US$`,
    );
  });
});

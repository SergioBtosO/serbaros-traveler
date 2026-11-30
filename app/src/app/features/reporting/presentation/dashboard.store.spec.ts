import { TestBed } from '@angular/core/testing';
import type { Instant } from '@/shared/kernel/domain/time';
import { GetDashboardSummaryQuery } from '../application/get-dashboard-summary.query';
import { TravelerNameSource } from '../application/traveler-name-source';
import {
  DeleteTripFromDashboard,
  DuplicateTripFromDashboard,
  TripCatalog,
  type TripActionOutcome,
} from '../application/trip-card-actions';
import { TripMetricsSource } from '../application/trip-metrics-source';
import type { TripMetrics } from '../domain/dashboard-summary';
import { DashboardStore } from './dashboard.store';

/** Doble de TripCatalog que registra las llamadas y devuelve el resultado indicado. */
class RecordingCatalog extends TripCatalog {
  readonly calls: string[] = [];
  outcome: TripActionOutcome = { ok: true, title: 'Roma' };
  async duplicate(id: string) {
    this.calls.push(`duplicate:${id}`);
    return this.outcome;
  }
  async remove(id: string) {
    this.calls.push(`remove:${id}`);
    return this.outcome;
  }
}

function setup(
  source: TripMetricsSource,
  travelerName: string | null = 'Ana',
  catalog = new RecordingCatalog(),
) {
  TestBed.configureTestingModule({
    providers: [
      { provide: TripMetricsSource, useValue: source },
      {
        provide: TravelerNameSource,
        useValue: { currentName: async () => travelerName } satisfies TravelerNameSource,
      },
      {
        provide: GetDashboardSummaryQuery,
        useFactory: (s: TripMetricsSource, t: TravelerNameSource) =>
          new GetDashboardSummaryQuery(s, t),
        deps: [TripMetricsSource, TravelerNameSource],
      },
      { provide: TripCatalog, useValue: catalog },
      { provide: DuplicateTripFromDashboard, useValue: new DuplicateTripFromDashboard(catalog) },
      { provide: DeleteTripFromDashboard, useValue: new DeleteTripFromDashboard(catalog) },
      DashboardStore,
    ],
  });
  return TestBed.inject(DashboardStore);
}

describe('DashboardStore (m8)', () => {
  it('carga métricas y nombre del Viajero en estado ready', async () => {
    const store = setup({
      list: async (): Promise<readonly TripMetrics[]> => [
        {
          id: 't1',
          title: 'Roma',
          startDate: null,
          endDate: null,
          updatedAt: '2026-11-25T10:00:00.000Z' as Instant,
          countryIds: ['IT'],
          stops: 2,
          nights: 3,
          distanceKm: 0,
          travelers: 2,
          membersMin: 2,
          membersMax: 8,
          effectivePeople: 2,
          currency: 'EUR',
          perPersonEurCents: 10_000,
          groupTotalEurCents: 20_000,
          actualSpentEurCents: 0,
        },
      ],
    });
    expect(store.state()).toBe('loading');
    await store.load();
    expect(store.state()).toBe('ready');
    expect(store.travelerName()).toBe('Ana');
    expect(store.summary().trips).toBe(1);
    expect(store.trips()).toHaveLength(1);
  });

  it('pasa a error si falla la consulta y se recupera al reintentar', async () => {
    let fail = true;
    const store = setup({
      list: async () => {
        if (fail) throw new Error('db error');
        return [];
      },
    });
    await store.load();
    expect(store.state()).toBe('error');

    fail = false;
    await store.load();
    expect(store.state()).toBe('ready');
    expect(store.trips()).toEqual([]);
  });

  it('duplicar avisa «Viaje duplicado» y recarga la lista', async () => {
    const catalog = new RecordingCatalog();
    let loads = 0;
    const store = setup({ list: async () => (loads++, []) }, 'Ana', catalog);
    await store.load();
    await store.duplicate('t1');
    expect(catalog.calls).toEqual(['duplicate:t1']);
    expect(store.notice()).toEqual({ text: 'Viaje duplicado', error: false });
    expect(loads).toBe(2);
    expect(store.state()).toBe('ready');
  });

  it('eliminar avisa con el título y un error se muestra con su texto', async () => {
    const catalog = new RecordingCatalog();
    const store = setup({ list: async () => [] }, 'Ana', catalog);
    await store.remove('t1');
    expect(store.notice()).toEqual({ text: '"Roma" eliminado', error: false });
    catalog.outcome = { ok: false, code: 'TRIP_NOT_PERSISTED' };
    await store.remove('t1');
    expect(store.notice()?.error).toBe(true);
    expect(store.notice()?.text).toContain('No se pudo guardar');
  });
});

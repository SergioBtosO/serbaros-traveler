import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import type { TripOverview } from '../../application/plan-trip-reader';
import {
  ClearSummaryActivity,
  GetSummaryActivityQuery,
} from '../../application/summary-activity.use-cases';
import { GetTripReadinessQuery } from '../../application/trip-readiness.query';
import { FixedRateCatalog } from '../../testing/fixed-rate-catalog';
import { InMemoryTripPlanRepository } from '../../testing/in-memory-trip-plan-repository';
import { StubPlanTripReader } from '../../testing/stub-plan-trip-reader';
import { planTripId, samplePlan } from '../../testing/trip-plan-fixtures';
import { SummaryPage, timeLabel } from './summary.page';

const OVERVIEW: TripOverview = {
  dates: { start: '2026-12-09' as LocalDate, end: '2026-12-16' as LocalDate },
  membersMin: 2,
  membersMax: 8,
  baseCurrency: 'EUR',
  goal: { scope: 'group', amount: { amountMinor: 300000, currency: 'EUR' } },
  confirmed: 0,
  registered: 2,
};

@Component({ template: '' })
class EmptyRoute {}

async function setup(overview: TripOverview | null = OVERVIEW, initialUrl?: string) {
  const tripId = planTripId(1);
  const reader = new StubPlanTripReader(
    new Map(),
    new Map(),
    overview ? new Map([[tripId, overview]]) : new Map(),
  );
  reader.lines.set(tripId, [
    {
      id: 'a2',
      at: '2026-11-25T09:30:00.000Z' as Instant,
      category: 'member',
      text: 'Ana marcada como Confirmado',
    },
    {
      id: 'a1',
      at: '2026-11-24T08:05:00.000Z' as Instant,
      category: 'route',
      text: 'Se añadió parada #1: Tokio (0 noches)',
    },
  ]);
  TestBed.configureTestingModule({
    imports: [SummaryPage],
    providers: [
      provideRouter([
        { path: 'editar-viaje', outlet: 'modal', component: EmptyRoute },
        { path: '**', component: EmptyRoute },
      ]),
      {
        provide: GetTripReadinessQuery,
        useValue: new GetTripReadinessQuery(
          new InMemoryTripPlanRepository([samplePlan(1)]),
          reader,
          new FixedRateCatalog(),
          new FixedClock('2026-11-25T10:00:00.000Z'),
        ),
      },
      { provide: GetSummaryActivityQuery, useValue: new GetSummaryActivityQuery(reader) },
      { provide: ClearSummaryActivity, useValue: new ClearSummaryActivity(reader) },
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: new BehaviorSubject(convertToParamMap({})),
          pathFromRoot: [{ snapshot: { paramMap: convertToParamMap({ tripId }) } }],
        },
      },
    ],
  });
  if (initialUrl) await TestBed.inject(Router).navigateByUrl(initialUrl);
  const fixture = TestBed.createComponent(SummaryPage);
  for (let i = 0; i < 4; i++) {
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await fixture.whenStable();
  }
  const el = fixture.nativeElement as HTMLElement;
  const text = (testId: string) =>
    el.querySelector(`[data-testid="${testId}"]`)?.textContent?.replace(/\s+/g, ' ').trim();
  const settle = async () => {
    for (let i = 0; i < 4; i++) {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await fixture.whenStable();
    }
  };
  const readiness = TestBed.inject(GetTripReadinessQuery);
  return { el, text, settle, reader, tripId, readiness };
}

describe('SummaryPage (P08)', () => {
  it('cuenta regresiva, preparación con sus enlaces y definición del viaje', async () => {
    const { el, text } = await setup();
    expect(text('summary-countdown')).toBe('Faltan 14 días');
    // Ruta y presupuesto listos; nadie confirmado todavía.
    expect(text('summary-readiness')).toBe('2 / 3 listos');
    const rows = [...el.querySelectorAll('li[data-ready]')];
    expect(rows.map((r) => r.getAttribute('data-ready'))).toEqual(['true', 'true', 'false']);
    expect(rows[0]!.textContent).toContain('Ruta 1: 3 paradas · 4 noches');
    expect(rows[1]!.textContent).toContain('650,00\u00a0€ / persona (2 tramos)');
    expect(rows[2]!.textContent).toContain('0 confirmados de 2 registrados');
    expect(rows[2]!.querySelector('a')?.getAttribute('href')).toContain('integrantes');
    expect(text('summary-definition')).toContain('09/12/2026 – 16/12/2026');
    expect(text('summary-definition')).toContain('2–8 pers.');
    expect(text('summary-definition')).toContain('3.000,00 € / grupo');
  });

  it('bitácora (RN-10): de lo más reciente a lo más antiguo, con su categoría, y «Borrar historial» confirma (D-21)', async () => {
    const { el, text, settle, reader, tripId } = await setup();
    const items = [...el.querySelectorAll('[data-testid="summary-history"] li')].map((li) =>
      li.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(items[0]).toContain('Ana marcada como Confirmado');
    expect(items[0]).toContain('Integrantes ·');
    expect(items[1]).toContain('Rutas ·');
    const clear = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Borrar historial',
    )!;
    clear.click();
    await settle();
    expect(document.body.textContent).toContain('¿Borrar el historial de cambios?');
    document.querySelector<HTMLButtonElement>('[data-testid=confirm-dialog-ok]')!.click();
    await settle();
    expect(reader.lines.has(tripId)).toBe(false);
    expect(text('summary-history-empty')).toContain('Aún no hay ajustes registrados');
    expect(text('summary-status')).toBe('Historial borrado');
  });

  it('carga una vez al entrar y recarga solo al cerrar el modal «Editar viaje»', async () => {
    const { settle, readiness } = await setup();
    const execute = vi.spyOn(readiness, 'execute');
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/resumen');
    await settle();
    expect(execute).not.toHaveBeenCalled();
    await router.navigateByUrl('/resumen(modal:editar-viaje)');
    await settle();
    expect(execute).not.toHaveBeenCalled();
    await router.navigateByUrl('/resumen');
    await settle();
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('si entra con el modal ya abierto, recarga al cerrarlo', async () => {
    const { settle, readiness } = await setup(OVERVIEW, '/resumen(modal:editar-viaje)');
    const router = TestBed.inject(Router);
    const execute = vi.spyOn(readiness, 'execute');
    await router.navigateByUrl('/resumen');
    await settle();
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('sin viaje, lo dice', async () => {
    const { el } = await setup(null);
    expect(el.textContent).toContain('Este viaje ya no existe');
  });

  it('textos del estado temporal (RN-08)', () => {
    expect(timeLabel({ kind: 'upcoming', daysLeft: 1 })).toBe('Falta 1 día');
    expect(timeLabel({ kind: 'ongoing' })).toBe('Viaje en curso');
    expect(timeLabel({ kind: 'finished' })).toBe('Viaje finalizado');
    expect(timeLabel({ kind: 'undefined' })).toBe('Fechas por definir');
  });
});

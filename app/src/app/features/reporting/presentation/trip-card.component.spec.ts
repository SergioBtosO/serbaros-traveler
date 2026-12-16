import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideZard } from '@/shared/core/provider/providezard';
import { Clock } from '@/shared/kernel/application/clock';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { TripCoverSource } from '../application/trip-cover-source';
import type { TripMetrics } from '../domain/dashboard-summary';
import { TripCardComponent } from './trip-card.component';

function metrics(overrides: Partial<TripMetrics> = {}): TripMetrics {
  return {
    id: 't1',
    title: 'Islandia',
    startDate: '2026-12-01' as LocalDate,
    endDate: '2026-12-10' as LocalDate,
    updatedAt: '2026-11-25T10:00:00.000Z' as Instant,
    countryIds: [],
    stops: 0,
    nights: 0,
    distanceKm: 0,
    travelers: 0,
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

class FakeCovers extends TripCoverSource {
  readonly calls: string[] = [];
  readonly blobs = new Map<string, Blob>();
  cover(tripId: string): Promise<Blob | null> {
    this.calls.push(tripId);
    return Promise.resolve(this.blobs.get(tripId) ?? null);
  }
}

@Component({
  imports: [TripCardComponent],
  template: `<tr-trip-card [trip]="trip()" />`,
})
class HostComponent {
  readonly trip = signal(metrics());
}

async function render(covers = new FakeCovers()) {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue(
    `blob:${globalThis.location.origin}/00000001-0000-4000-8000-000000000000`,
  );
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  TestBed.configureTestingModule({
    imports: [HostComponent],
    providers: [
      provideZard(),
      provideRouter([{ path: 'respaldo', component: HostComponent }]),
      { provide: TripCoverSource, useValue: covers },
      { provide: Clock, useValue: new FixedClock('2026-11-25T10:00:00.000Z') },
    ],
  });
  const fixture = TestBed.createComponent(HostComponent);
  const settle = async () => {
    for (let i = 0; i < 4; i++) {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await fixture.whenStable();
    }
  };
  await settle();
  const header = () =>
    fixture.nativeElement.querySelector('[data-has-cover]') as HTMLElement | null;
  const img = () =>
    fixture.nativeElement.querySelector('[data-testid="blob-image"]') as HTMLImageElement | null;
  return { fixture, host: fixture.componentInstance, settle, header, img, covers };
}

describe('TripCardComponent: portada (RN-07)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
    document.querySelectorAll('.cdk-overlay-container').forEach((n) => n.remove());
  });

  it('sin portada, la cabecera queda como estaba', async () => {
    const { header, img, covers } = await render();
    expect(covers.calls).toEqual(['t1']);
    expect(header()).toBeNull();
    expect(img()).toBeNull();
  });

  it('con portada, la pinta de fondo (decorativa) y vuelve a leerla al editar el viaje', async () => {
    const covers = new FakeCovers();
    covers.blobs.set('t1', new Blob(['jpeg'], { type: 'image/jpeg' }));
    const { host, settle, header, img } = await render(covers);
    expect(header()).not.toBeNull();
    expect(img()?.getAttribute('alt')).toBe('');
    expect(img()?.getAttribute('src')).toMatch(/^blob:/);

    covers.blobs.delete('t1');
    host.trip.set(metrics({ updatedAt: '2026-11-26T10:00:00.000Z' as Instant }));
    await settle();
    expect(covers.calls).toEqual(['t1', 't1']);
    expect(header()).toBeNull();
  });

  it('si la lectura falla, sigue sin portada', async () => {
    const covers = new FakeCovers();
    vi.spyOn(covers, 'cover').mockRejectedValue(new Error('cerrada'));
    const { header } = await render(covers);
    expect(header()).toBeNull();
  });

  it('el menú de la tarjeta enlaza «Exportar viaje» a /respaldo?viaje=<id>', async () => {
    const { fixture, settle } = await render();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[aria-label="Acciones del viaje Islandia"]')!
      .click();
    await settle();
    const item = document.querySelector<HTMLElement>('[aria-label="Exportar viaje Islandia"]')!;
    expect(item.textContent).toContain('Exportar viaje');
    item.click();
    await settle();
    expect(TestBed.inject(Router).url).toBe('/respaldo?viaje=t1');
  });
});

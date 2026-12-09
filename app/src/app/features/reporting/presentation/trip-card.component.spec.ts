import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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
  template: `<tr-trip-card [trip]="trip()" [variant]="variant()" />`,
})
class HostComponent {
  readonly trip = signal(metrics());
  readonly variant = signal<'recent' | 'full'>('full');
}

async function render(covers = new FakeCovers(), variant: 'recent' | 'full' = 'full') {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue(
    `blob:${globalThis.location.origin}/00000001-0000-4000-8000-000000000000`,
  );
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  TestBed.configureTestingModule({
    imports: [HostComponent],
    providers: [
      provideRouter([]),
      { provide: TripCoverSource, useValue: covers },
      { provide: Clock, useValue: new FixedClock('2026-11-25T10:00:00.000Z') },
    ],
  });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.componentInstance.variant.set(variant);
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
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

  it('la tarjeta reciente de Inicio no la lee, como el legacy', async () => {
    const { covers, img } = await render(new FakeCovers(), 'recent');
    expect(covers.calls).toEqual([]);
    expect(img()).toBeNull();
  });

  it('si la lectura falla, sigue sin portada', async () => {
    const covers = new FakeCovers();
    vi.spyOn(covers, 'cover').mockRejectedValue(new Error('cerrada'));
    const { header } = await render(covers);
    expect(header()).toBeNull();
  });
});

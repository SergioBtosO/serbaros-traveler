import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { Clock } from '@/shared/kernel/application/clock';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import type { LocalDate } from '@/shared/kernel/domain/time';
import { MapImageRenderer } from '../application/report-ports';
import { summarizeGlobalCountries, WORLD_COUNTRIES_FALLBACK } from '../domain/dashboard-summary';
import { DashboardStore } from './dashboard.store';
import { LoadStateComponent } from './load-state.component';
import { reloadOnNavigation } from './modal-links';

type CountryFilter = 'all' | 'visited' | 'planned';

const VISITED_COLOR = '#10b981';
const PLANNED_COLOR = '#f59e0b';

/** Dashboard · Estadísticas: KPI globales y mapa mundial de países visitados y por visitar. */
@Component({
  selector: 'tr-statistics-page',
  imports: [DecimalPipe, LoadStateComponent, ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './statistics.page.html',
})
export class StatisticsPage implements OnInit {
  protected readonly store = inject(DashboardStore);
  private readonly mapRenderer = inject(MapImageRenderer, { optional: true });
  private readonly clock = inject(Clock, { optional: true });

  protected readonly filter = signal<CountryFilter>('all');
  protected readonly mapUrl = signal<string | null>(null);
  private objectUrl: string | null = null;
  private renderRun = 0;

  protected readonly globalCountries = computed(() => {
    const today = this.todayDate();
    return summarizeGlobalCountries(this.store.trips(), today);
  });

  protected readonly filteredCountries = computed(() => {
    const f = this.filter();
    const list = this.globalCountries().countries;
    return f === 'all' ? list : list.filter((c) => c.status === f);
  });

  protected readonly paintedMap = computed(() => {
    const map = new Map<string, string>();
    for (const c of this.filteredCountries()) {
      map.set(c.key, c.status === 'visited' ? VISITED_COLOR : PLANNED_COLOR);
    }
    return map;
  });

  constructor() {
    reloadOnNavigation(() => this.store.refresh());
    effect(() => {
      if (this.store.state() !== 'ready') return;
      const painted = this.paintedMap();
      const s = this.store.summary();
      const global = this.globalCountries();
      void this.updateMap(painted, {
        countries: global.totalCount,
        totalCountries: WORLD_COUNTRIES_FALLBACK,
        cities: s.stops,
        distanceKm: s.distanceKm,
      });
    });
    inject(DestroyRef).onDestroy(() => this.revokeObjectUrl());
  }

  protected compactEur(eurCents: number): string {
    return formatAmount({ amountMinor: eurCents, currency: 'EUR' }, { compact: true });
  }

  ngOnInit(): void {
    void this.store.load();
  }

  private todayDate(): LocalDate {
    if (this.clock) return this.clock.today();
    const now = new Date();
    const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return iso as LocalDate;
  }

  private async updateMap(
    paintedCountries: ReadonlyMap<string, string>,
    stats: { countries: number; totalCountries: number; cities: number; distanceKm: number },
  ): Promise<void> {
    if (!this.mapRenderer?.renderSvg) return;
    const run = ++this.renderRun;
    const svg = await this.mapRenderer.renderSvg({
      paintedCountries,
      stops: [],
      legs: [],
      routeColor: '#38bdf8',
      stats,
    });
    if (run !== this.renderRun || !svg) return;
    this.revokeObjectUrl();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    this.objectUrl = url;
    this.mapUrl.set(url);
  }

  private revokeObjectUrl(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }
}

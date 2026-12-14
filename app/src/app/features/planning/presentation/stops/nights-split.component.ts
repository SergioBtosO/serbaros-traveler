import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideClock, lucideMoon } from '@ng-icons/lucide';
import { ZardCardComponent } from '@/shared/components/card';
import { haversineKm } from '@/shared/kernel/domain/geo-point';
import { PlannerStore } from '../planner.store';
import { estimateLegMinutes, formatLegDuration } from '../transport-modes';

/** Colores de la barra por ciudad: tonos bien separados, en orden de la ruta. */
const SPLIT_COLORS = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#a855f7',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#6366f1',
] as const;

interface SplitSegment {
  readonly id: string;
  readonly name: string;
  readonly nights: number;
  readonly color: string;
}

/**
 * Reparto de noches por ciudad de la ruta en edición, en una barra proporcional, más el tiempo
 * total estimado de los trayectos (solo tramos conectados). Se recalcula al cambiar la ruta.
 */
@Component({
  selector: 'tr-nights-split',
  imports: [NgIcon, ZardCardComponent],
  viewProviders: [provideIcons({ lucideClock, lucideMoon })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './nights-split.component.html',
})
export class NightsSplitComponent {
  protected readonly store = inject(PlannerStore);

  protected readonly segments = computed<readonly SplitSegment[]>(() =>
    this.store.stops().map((stop, i) => ({
      id: stop.id,
      name: stop.place.name,
      nights: stop.nights,
      color: SPLIT_COLORS[i % SPLIT_COLORS.length],
    })),
  );

  protected readonly totalNights = computed(() =>
    this.segments().reduce((sum, s) => sum + s.nights, 0),
  );

  protected readonly travelTime = computed(() => {
    const stops = this.store.stops();
    let minutes = 0;
    for (let i = 1; i < stops.length; i++) {
      const to = stops[i];
      if (!to.connectedFromPrev) continue;
      const km = haversineKm(stops[i - 1].place.point, to.place.point);
      minutes += estimateLegMinutes(to.transportFromPrev, km);
    }
    return minutes > 0 ? formatLegDuration(minutes) : null;
  });

  protected readonly barLabel = computed(
    () =>
      'Reparto de noches: ' +
      this.segments()
        .map((s) => `${s.name} ${s.nights} ${s.nights === 1 ? 'noche' : 'noches'}`)
        .join(', '),
  );
}

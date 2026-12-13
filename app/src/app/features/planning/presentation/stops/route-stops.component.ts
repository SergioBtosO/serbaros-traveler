import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowDown,
  lucideArrowUp,
  lucideBike,
  lucideBus,
  lucideCar,
  lucideChevronDown,
  lucideClock,
  lucideFootprints,
  lucideHouse,
  lucideLink,
  lucidePlane,
  lucideRepeat,
  lucidePlus,
  lucideMinus,
  lucideScissors,
  lucideShip,
  lucideTrainFront,
  lucideTrash2,
} from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import {
  CityComboboxComponent,
  type CitySearchResult,
  type CitySearchState,
} from '@/shared/ui/city-combobox/city-combobox.component';
import { haversineKm } from '@/shared/kernel/domain/geo-point';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { PlaceCandidate } from '../../application/geocoder';
import { PLACE_QUERY_MAX } from '../../application/search-places.query';
import { visitNumber, type Stop } from '../../domain/stop';
import { stopPinColor, timesInRoute } from '../map-stops';
import { PlannerStore } from '../planner.store';
import {
  estimateLegMinutes,
  formatLegDuration,
  TRANSPORT_COLORS,
  TRANSPORT_LABELS,
  TRANSPORT_OPTIONS,
} from '../transport-modes';

const CUT_LEG_COLOR = '#94a3b8';

/**
 * Paradas de la ruta en edición: buscador flotante de ciudades, chips rápidos de otras rutas,
 * lista de paradas en 2 filas sin truncar y conector de transporte colapsado entre paradas.
 */
@Component({
  selector: 'tr-route-stops',
  imports: [CityComboboxComponent, ConfirmDialogComponent, NgIcon, ZardButtonComponent],
  viewProviders: [
    provideIcons({
      lucideArrowDown,
      lucideArrowUp,
      lucideBike,
      lucideBus,
      lucideCar,
      lucideChevronDown,
      lucideClock,
      lucideFootprints,
      lucideHouse,
      lucideLink,
      lucidePlane,
      lucideRepeat,
      lucidePlus,
      lucideMinus,
      lucideScissors,
      lucideShip,
      lucideTrainFront,
      lucideTrash2,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './route-stops.component.html',
})
export class RouteStopsComponent {
  protected readonly store = inject(PlannerStore);
  protected readonly query = signal('');
  protected readonly queryMax = PLACE_QUERY_MAX;
  protected readonly transports = TRANSPORT_OPTIONS;
  protected readonly openLegId = signal<string | null>(null);
  protected readonly toConvert = signal<Stop | null>(null);
  protected readonly convertOpen = signal(false);
  /** Color del número: el mismo del pin en el mapa (inicio azul, escala verde, fin violeta). */
  protected readonly pinColor = stopPinColor;

  protected readonly comboboxState = computed<CitySearchState>(() => {
    const search = this.store.search();
    const stops = this.store.stops();
    return {
      scope: search.scope,
      status: search.status,
      results: search.results.map((place) => {
        const times = timesInRoute(stops, place);
        return {
          name: place.name,
          countryNameEs: place.countryNameEs,
          point: place.point,
          badge: times > 0 ? `En ruta (${times})` : undefined,
          actionLabel: times > 0 ? 'Repetir' : '+ Añadir',
        };
      }),
    };
  });

  // `always`: en español los miles de 4 cifras no se agrupan por defecto («1053»); aquí sí («1.053»).
  private readonly km = new Intl.NumberFormat('es-ES', {
    useGrouping: 'always',
  } as Intl.NumberFormatOptions);

  protected transportColor(mode: TransportMode): string {
    return TRANSPORT_COLORS[mode];
  }

  /** Color del tramo: el de su transporte; cortado, gris. */
  protected legTint(stop: Stop): string {
    return stop.connectedFromPrev ? TRANSPORT_COLORS[stop.transportFromPrev] : CUT_LEG_COLOR;
  }

  /** Línea del tramo: siempre discontinua y neutra; cortado, punteada y más tenue. */
  protected legRail(stop: Stop): string {
    return stop.connectedFromPrev
      ? 'repeating-linear-gradient(to bottom, color-mix(in srgb, var(--muted-foreground) 55%, transparent) 0 6px, transparent 6px 10px)'
      : 'repeating-linear-gradient(to bottom, color-mix(in srgb, var(--muted-foreground) 35%, transparent) 0 2px, transparent 2px 6px)';
  }

  protected transportLabel(mode: TransportMode): string {
    return TRANSPORT_LABELS[mode];
  }

  protected transportIcon(mode: TransportMode): string {
    return this.transports.find((t) => t.mode === mode)?.icon ?? 'lucideBus';
  }

  protected toggleLeg(stopId: string): void {
    this.openLegId.update((current) => (current === stopId ? null : stopId));
  }

  /** Tiempo estimado del tramo que llega a la parada `index` (según su transporte). */
  protected legDuration(index: number): string {
    const stops = this.store.stops();
    const from = stops[index - 1];
    const to = stops[index];
    if (!from || !to) return '';
    const km = haversineKm(from.place.point, to.place.point);
    return formatLegDuration(estimateLegMinutes(to.transportFromPrev, km));
  }

  /** Km del tramo que llega a la parada `index` (legacy `getEstimatedTransportLegInfoEur`). */
  protected legKm(index: number): string {
    const stops = this.store.stops();
    const from = stops[index - 1];
    const to = stops[index];
    return from && to
      ? this.km.format(Math.round(haversineKm(from.place.point, to.place.point)))
      : '0';
  }

  protected onInput(value: string): void {
    this.query.set(value);
    void this.store.searchPlace(value, 'popular');
  }

  protected searchWorld(query: string): void {
    void this.store.searchPlace(query, 'world');
  }

  protected clear(): void {
    this.query.set('');
    this.store.clearSearch();
  }

  protected addFromCombobox(result: CitySearchResult): void {
    const match = this.store
      .search()
      .results.find(
        (r) =>
          r.name === result.name &&
          r.point.lat === result.point.lat &&
          r.point.lon === result.point.lon,
      );
    const candidate: PlaceCandidate = match ?? {
      name: result.name,
      countryNameEs: result.countryNameEs,
      countryNameEn: '',
      point: result.point,
    };
    this.query.set('');
    void this.store.addPlace(candidate);
  }

  protected visit(index: number): number {
    return visitNumber(this.store.stops(), index);
  }

  protected setNights(stop: Stop, value: string): void {
    const nights = Number(value);
    if (Number.isSafeInteger(nights) && nights >= 0 && nights !== stop.nights)
      void this.store.setNights(stop, nights);
  }

  /** Botones − / + de las noches. */
  protected stepNights(stop: Stop, delta: number): void {
    const nights = Math.max(0, stop.nights + delta);
    if (nights !== stop.nights) void this.store.setNights(stop, nights);
  }

  protected askConvert(stop: Stop): void {
    this.toConvert.set(stop);
    this.convertOpen.set(true);
  }

  protected confirmConvert(): void {
    const stop = this.toConvert();
    if (stop) void this.store.convertStop(stop);
  }
}

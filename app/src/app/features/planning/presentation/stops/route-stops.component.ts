import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowDown,
  lucideArrowUp,
  lucideBike,
  lucideBus,
  lucideCar,
  lucideChevronDown,
  lucideFootprints,
  lucideHouse,
  lucideLink,
  lucidePlane,
  lucideRepeat,
  lucideScissors,
  lucideShip,
  lucideTrainFront,
  lucideTrash2,
} from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import {
  CityComboboxComponent,
  type CitySearchResult,
  type CitySearchState,
} from '@/shared/ui/city-combobox/city-combobox.component';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import { haversineKm } from '@/shared/kernel/domain/geo-point';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { PlaceCandidate } from '../../application/geocoder';
import { PLACE_QUERY_MAX } from '../../application/search-places.query';
import { visitNumber, type Stop } from '../../domain/stop';
import { timesInRoute } from '../map-stops';
import { PlannerStore } from '../planner.store';
import { TRANSPORT_LABELS, TRANSPORT_OPTIONS } from '../transport-modes';
import { RouteStyleComponent } from './route-style.component';

/**
 * Paradas de la ruta en edición: buscador flotante de ciudades, chips rápidos de otras rutas,
 * lista de paradas en 2 filas sin truncar y conector de transporte colapsado entre paradas.
 */
@Component({
  selector: 'tr-route-stops',
  imports: [
    CityComboboxComponent,
    ConfirmDialogComponent,
    NgIcon,
    RouteStyleComponent,
    ZardButtonComponent,
  ],
  viewProviders: [
    provideIcons({
      lucideArrowDown,
      lucideArrowUp,
      lucideBike,
      lucideBus,
      lucideCar,
      lucideChevronDown,
      lucideFootprints,
      lucideHouse,
      lucideLink,
      lucidePlane,
      lucideRepeat,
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
  protected readonly convertOpen = signal(false);
  protected readonly toConvert = signal<Stop | null>(null);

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

  /** Texto de la confirmación (legacy `convertStopToOrigin`, l. 13667). */
  protected readonly convertText = computed(() => {
    const stop = this.toConvert();
    const stops = this.store.stops();
    const next = stop && stops[0]?.id === stop.id ? stops[1] : undefined;
    return `Se quita de las paradas de esta ruta y pasa a ser una ciudad donde viven integrantes.${
      next ? ` ${next.place.name} será el nuevo destino.` : ''
    }`;
  });

  protected askConvert(stop: Stop): void {
    this.toConvert.set(stop);
    this.convertOpen.set(true);
  }

  protected convert(): void {
    const stop = this.toConvert();
    if (stop) void this.store.convertStop(stop);
  }

  private readonly km = new Intl.NumberFormat('es-ES');

  protected transportLabel(mode: TransportMode): string {
    return TRANSPORT_LABELS[mode];
  }

  protected transportIcon(mode: TransportMode): string {
    return this.transports.find((t) => t.mode === mode)?.icon ?? 'lucideBus';
  }

  protected toggleLeg(stopId: string): void {
    this.openLegId.update((current) => (current === stopId ? null : stopId));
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
}

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowDown,
  lucideArrowUp,
  lucideBike,
  lucideBus,
  lucideCar,
  lucideFootprints,
  lucideHouse,
  lucideLink,
  lucidePlane,
  lucideRepeat,
  lucideScissors,
  lucideSearch,
  lucideShip,
  lucideTrainFront,
  lucideTrash2,
  lucideX,
} from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardInputComponent } from '@/shared/components/input';
import type { PlaceCandidate } from '../../application/geocoder';
import { PLACE_QUERY_MAX } from '../../application/search-places.query';
import { visitNumber, type Stop } from '../../domain/stop';
import { haversineKm } from '@/shared/kernel/domain/geo-point';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import { timesInRoute } from '../map-stops';
import { PlannerStore } from '../planner.store';
import { TRANSPORT_LABELS, TRANSPORT_OPTIONS } from '../transport-modes';
import { RouteBarComponent } from './route-bar.component';
import { OriginsCardComponent } from './origins-card.component';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import { RouteStyleComponent } from './route-style.component';

/**
 * Paradas de la ruta en edición (TV1-027, legacy `#panel-cities`, l. 2636): buscar una ciudad (lista
 * rápida al escribir, el mundo con «Buscar»), añadirla, reordenar, cambiar las noches y quitarla.
 * TV1-028: la barra de rutas y, en cada parada, el transporte del tramo, sus km y cortarlo.
 */
@Component({
  selector: 'tr-route-stops',
  imports: [
    ConfirmDialogComponent,
    OriginsCardComponent,
    NgIcon,
    RouteBarComponent,
    RouteStyleComponent,
    ZardButtonComponent,
    ZardInputComponent,
  ],
  viewProviders: [
    provideIcons({
      lucideArrowDown,
      lucideArrowUp,
      lucideBike,
      lucideBus,
      lucideCar,
      lucideFootprints,
      lucideHouse,
      lucideLink,
      lucidePlane,
      lucideRepeat,
      lucideScissors,
      lucideSearch,
      lucideShip,
      lucideTrainFront,
      lucideTrash2,
      lucideX,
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
  protected readonly addModes = [
    { value: 'stop' as const, label: 'Parada' },
    { value: 'origin' as const, label: 'Origen' },
  ];
  protected readonly convertOpen = signal(false);
  protected readonly toConvert = signal<Stop | null>(null);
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

  protected searchWorld(event?: Event): void {
    event?.preventDefault();
    void this.store.searchPlace(this.query(), 'world');
  }

  protected clear(): void {
    this.query.set('');
    this.store.clearSearch();
  }

  protected add(candidate: PlaceCandidate): void {
    this.query.set('');
    void this.store.addPlace(candidate);
  }

  protected inRoute(candidate: PlaceCandidate): number {
    return timesInRoute(this.store.stops(), candidate);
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

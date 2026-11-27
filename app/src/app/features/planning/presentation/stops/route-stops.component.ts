import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowDown,
  lucideArrowUp,
  lucideRepeat,
  lucideSearch,
  lucideTrash2,
  lucideX,
} from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardInputComponent } from '@/shared/components/input';
import type { PlaceCandidate } from '../../application/geocoder';
import { PLACE_QUERY_MAX } from '../../application/search-places.query';
import { visitNumber, type Stop } from '../../domain/stop';
import { timesInRoute } from '../map-stops';
import { PlannerStore } from '../planner.store';

/**
 * Paradas de la ruta en edición (TV1-027, legacy `#panel-cities`, l. 2636): buscar una ciudad (lista
 * rápida al escribir, el mundo con «Buscar»), añadirla, reordenar, cambiar las noches y quitarla.
 * Varias rutas, transporte por tramo y cortar tramos llegan con TV1-028.
 */
@Component({
  selector: 'tr-route-stops',
  imports: [NgIcon, ZardButtonComponent, ZardInputComponent],
  viewProviders: [
    provideIcons({
      lucideArrowDown,
      lucideArrowUp,
      lucideRepeat,
      lucideSearch,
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

import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronDown, lucideChevronUp } from '@ng-icons/lucide';
import type { TripId } from '@/shared/kernel/domain/ids';
import { PlannerStore } from '../planner.store';
import { RouteBarComponent } from '../stops/route-bar.component';
import { WorldMapComponent } from './world-map.component';

/**
 * Pestaña «Mapa» del Planificador: mapa del mundo con las paradas de la ruta en edición y los orígenes.
 * Aquí no se pintan países (decisión del PO, 11-dic-2026): los países del viaje salen de sus paradas
 * (RN-30) y se ven en el mapa de Estadísticas.
 */
@Component({
  selector: 'tr-planner-map-page',
  imports: [NgIcon, RouteBarComponent, WorldMapComponent],
  viewProviders: [provideIcons({ lucideChevronDown, lucideChevronUp })],
  providers: [PlannerStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './planner-map.page.html',
})
export class PlannerMapPage {
  protected readonly store = inject(PlannerStore);
  /** Toggle de orígenes en el mapa (activado por defecto). */
  protected readonly showOrigins = signal(true);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  /** `:tripId` es de la ruta padre (`viajes/:tripId`). */
  private readonly tripId = toSignal(
    (this.route.parent ?? this.route).paramMap.pipe(map((params) => params.get('tripId'))),
    { initialValue: null },
  );

  protected goToMembers(): void {
    void this.router.navigate(['../integrantes'], { relativeTo: this.route });
  }

  constructor() {
    effect(() => {
      const id = this.tripId();
      if (id) untracked(() => void this.store.open(id as TripId));
    });
  }
}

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
import { ZardButtonComponent } from '@/shared/components/button';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import type { TripId } from '@/shared/kernel/domain/ids';
import { WorldMapComponent } from './map/world-map.component';
import { PlannerStore } from './planner.store';
import { RouteBarComponent } from './stops/route-bar.component';
import { RouteStopsComponent } from './stops/route-stops.component';

/**
 * Planificador: mapa del mundo con las paradas de la ruta en edición y los orígenes del viaje.
 */
@Component({
  selector: 'tr-planner-page',
  imports: [
    ConfirmDialogComponent,
    NgIcon,
    RouteBarComponent,
    RouteStopsComponent,
    WorldMapComponent,
    ZardButtonComponent,
  ],
  viewProviders: [provideIcons({ lucideChevronDown, lucideChevronUp })],
  providers: [PlannerStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './planner.page.html',
})
export class PlannerPage {
  protected readonly store = inject(PlannerStore);
  /** Toggle de orígenes en el mapa (activado por defecto). */
  protected readonly showOrigins = signal(true);
  /** Confirmación de «Limpiar paradas» (M01, D-21). */
  protected readonly confirmClear = signal(false);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  /** `:tripId` es de la ruta padre (`viajes/:tripId`). */
  private readonly tripId = toSignal(
    (this.route.parent ?? this.route).paramMap.pipe(map((params) => params.get('tripId'))),
    { initialValue: null },
  );

  protected goToMembers(): void {
    void this.router.navigate(['integrantes'], { relativeTo: this.route });
  }

  /** «Limpiar todo el mapa»: con el mapa vacío solo avisa; si no, pide confirmación (M01, D-21). */
  protected askClearMap(): void {
    if (this.store.mapIsClean()) this.store.announceMapClean();
    else this.confirmClear.set(true);
  }

  constructor() {
    effect(() => {
      const id = this.tripId();
      // `untracked`: el effect solo depende del viaje, no de las señales que lea `open()` (M1).
      if (id) untracked(() => void this.store.open(id as TripId));
    });
  }
}

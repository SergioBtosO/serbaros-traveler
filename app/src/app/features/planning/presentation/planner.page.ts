import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { ZardButtonComponent } from '@/shared/components/button';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import type { TripId } from '@/shared/kernel/domain/ids';
import { PlannerStore } from './planner.store';
import { RouteBarComponent } from './stops/route-bar.component';
import { RouteStopsComponent } from './stops/route-stops.component';

/**
 * Pestaña «Rutas» del Planificador: barra de rutas, paradas, tramos y orígenes del viaje.
 */
@Component({
  selector: 'tr-planner-page',
  imports: [ConfirmDialogComponent, RouteBarComponent, RouteStopsComponent, ZardButtonComponent],
  providers: [PlannerStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './planner.page.html',
})
export class PlannerPage {
  protected readonly store = inject(PlannerStore);
  /** Confirmación de «Limpiar paradas» (M01, D-21). */
  protected readonly confirmClear = signal(false);
  private readonly route = inject(ActivatedRoute);
  /** `:tripId` es de la ruta padre (`viajes/:tripId`). */
  private readonly tripId = toSignal(
    (this.route.parent ?? this.route).paramMap.pipe(map((params) => params.get('tripId'))),
    { initialValue: null },
  );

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

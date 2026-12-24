import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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
import { NightsSplitComponent } from './stops/nights-split.component';
import { OriginsCardComponent } from './stops/origins-card.component';
import { RouteBarComponent } from './stops/route-bar.component';
import { RoutePreviewComponent } from './stops/route-preview.component';
import { RouteStopsComponent } from './stops/route-stops.component';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/**
 * Pestaña «Rutas» del Planificador: barra de rutas, paradas, tramos y orígenes del viaje.
 */
@Component({
  selector: 'tr-planner-page',
  imports: [
    ConfirmDialogComponent,
    NightsSplitComponent,
    OriginsCardComponent,
    RouteBarComponent,
    RoutePreviewComponent,
    RouteStopsComponent,
    ZardButtonComponent,
  ],
  providers: [PlannerStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './planner.page.html',
})
export class PlannerPage {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(PlannerStore);
  /** Confirmación de «Limpiar paradas» (M01, D-21). */
  protected readonly confirmClear = signal(false);
  /** Escritorio (≥ 1024 px): columna derecha con mini-mapa. Fuera de ella no se carga el mapa. */
  protected readonly isDesktop = signal(false);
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
    const media = typeof window !== 'undefined' ? window.matchMedia?.('(min-width: 1024px)') : null;
    if (media) {
      this.isDesktop.set(media.matches);
      const onChange = (event: MediaQueryListEvent) => this.isDesktop.set(event.matches);
      media.addEventListener('change', onChange);
      inject(DestroyRef).onDestroy(() => media.removeEventListener('change', onChange));
    }
    effect(() => {
      const id = this.tripId();
      // `untracked`: el effect solo depende del viaje, no de las señales que lea `open()` (M1).
      if (id) untracked(() => void this.store.open(id as TripId));
    });
  }
}

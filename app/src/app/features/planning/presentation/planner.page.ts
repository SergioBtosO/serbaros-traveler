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
import { BrushPaletteComponent } from './countries/brush-palette.component';
import { CountryListComponent } from './countries/country-list.component';
import { WorldMapComponent } from './map/world-map.component';
import { PlannerStore } from './planner.store';
import { RouteStopsComponent } from './stops/route-stops.component';

type PlannerPanel = 'stops' | 'countries';

/**
 * Planificador (P14, P10). TV1-025/026: el mapa del mundo. TV1-027: pintar países por categoría desde
 * el mapa o la lista, con tooltip y nombres en español, y las paradas de la ruta en edición con sus
 * pines. Varias rutas, transporte y tramos llegan con TV1-028.
 */
@Component({
  selector: 'tr-planner-page',
  imports: [
    BrushPaletteComponent,
    ConfirmDialogComponent,
    CountryListComponent,
    RouteStopsComponent,
    WorldMapComponent,
    ZardButtonComponent,
  ],
  providers: [PlannerStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './planner.page.html',
})
export class PlannerPage {
  protected readonly store = inject(PlannerStore);
  protected readonly panels: readonly { id: PlannerPanel; label: string }[] = [
    { id: 'stops', label: 'Paradas' },
    { id: 'countries', label: 'Países' },
  ];
  protected readonly panel = signal<PlannerPanel>('stops');
  /** Confirmación de «Limpiar todo el mapa» (M01, D-21). */
  protected readonly confirmClear = signal(false);
  /** `:tripId` es de la ruta padre (`viajes/:tripId`). */
  private readonly tripId = toSignal(
    (inject(ActivatedRoute).parent ?? inject(ActivatedRoute)).paramMap.pipe(
      map((params) => params.get('tripId')),
    ),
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

import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import type { TripId } from '@/shared/kernel/domain/ids';
import { BrushPaletteComponent } from './countries/brush-palette.component';
import { CountryListComponent } from './countries/country-list.component';
import { WorldMapComponent } from './map/world-map.component';
import { PlannerStore } from './planner.store';

/**
 * Planificador (P14). TV1-025/026: el mapa del mundo. TV1-027: pintar países por categoría desde el
 * mapa o desde la lista, con tooltip y nombres en español. Las paradas llegan en el segundo PR de
 * TV1-027 y las rutas en TV1-028.
 */
@Component({
  selector: 'tr-planner-page',
  imports: [BrushPaletteComponent, CountryListComponent, WorldMapComponent],
  providers: [PlannerStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './planner.page.html',
})
export class PlannerPage {
  protected readonly store = inject(PlannerStore);
  /** `:tripId` es de la ruta padre (`viajes/:tripId`). */
  private readonly tripId = toSignal(
    (inject(ActivatedRoute).parent ?? inject(ActivatedRoute)).paramMap.pipe(
      map((params) => params.get('tripId')),
    ),
    { initialValue: null },
  );

  constructor() {
    effect(() => {
      const id = this.tripId();
      if (id) void this.store.open(id as TripId);
    });
  }
}

import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import type { TripId } from '@/shared/kernel/domain/ids';
import { GetTripPlanQuery } from '../application/trip-plan.use-cases';
import type { TripPlan } from '../domain/trip-plan';
import { WorldMapComponent } from './map/world-map.component';

const NO_COUNTRIES: ReadonlyMap<string, string> = new Map();

/** Países pintados del plan como `clave → color`, lo que pinta el mapa. */
export function paintedColors(plan: TripPlan | null): ReadonlyMap<string, string> {
  if (!plan) return NO_COUNTRIES;
  return new Map(
    Object.entries(plan.paintedCountries).map(([key, country]) => [key, country.color]),
  );
}

/**
 * Planificador (P14, TV1-025/026): el mapa del mundo con los países pintados del viaje. Pintar
 * países y añadir paradas llega con TV1-027 y TV1-028.
 */
@Component({
  selector: 'tr-planner-page',
  imports: [WorldMapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="planner-map-title" class="flex flex-col gap-3">
      <h2 id="planner-map-title" class="sr-only">Mapa del viaje</h2>
      <tr-world-map
        class="h-[60dvh] min-h-80 md:h-[calc(100dvh-15rem)]"
        [paintedCountries]="painted()"
      />
      <p class="text-muted-foreground text-sm">
        Pronto podrás pintar países y añadir paradas desde el mapa.
      </p>
    </section>
  `,
})
export class PlannerPage {
  private readonly getPlan = inject(GetTripPlanQuery);
  /** `:tripId` es de la ruta padre (`viajes/:tripId`). */
  private readonly tripId = toSignal(
    (inject(ActivatedRoute).parent ?? inject(ActivatedRoute)).paramMap.pipe(
      map((params) => params.get('tripId')),
    ),
    { initialValue: null },
  );
  protected readonly painted = signal(NO_COUNTRIES);

  constructor() {
    effect(() => {
      const id = this.tripId();
      if (id) void this.load(id);
    });
  }

  private async load(id: string): Promise<void> {
    try {
      const plan = await this.getPlan.execute(id as TripId);
      if (this.tripId() === id) this.painted.set(paintedColors(plan));
    } catch {
      // Sin plan legible, el mapa se muestra igual, sin países pintados.
      if (this.tripId() === id) this.painted.set(NO_COUNTRIES);
    }
  }
}

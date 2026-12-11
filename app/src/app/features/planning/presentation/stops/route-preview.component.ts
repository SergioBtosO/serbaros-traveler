import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowRight } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardCardComponent } from '@/shared/components/card';
import { WorldMapComponent } from '../map/world-map.component';
import { PlannerStore } from '../planner.store';

/**
 * Mini-mapa de la ruta en edición junto a la lista (escritorio). Lee las mismas señales que la
 * pestaña «Mapa», así refleja al momento cada parada, orden o transporte que se cambie.
 */
@Component({
  selector: 'tr-route-preview',
  imports: [NgIcon, RouterLink, WorldMapComponent, ZardButtonComponent, ZardCardComponent],
  viewProviders: [provideIcons({ lucideArrowRight })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div z-card class="gap-0 py-0" data-testid="route-preview">
      <div class="flex items-center justify-between gap-2 border-b px-4 py-2.5">
        <h3 class="text-sm font-semibold">Vista previa de la ruta</h3>
        <a z-button zType="outline" zSize="sm" routerLink="mapa" data-testid="route-preview-open">
          Abrir mapa <ng-icon name="lucideArrowRight" aria-hidden="true" />
        </a>
      </div>
      <tr-world-map
        class="block h-[clamp(260px,38vh,380px)]"
        [framed]="false"
        [controls]="false"
        [stops]="store.mapStops()"
        [legs]="store.mapLegs()"
        [routeStyle]="store.mapRouteStyle()"
        [describeCountry]="store.describe"
      />
    </div>
  `,
})
export class RoutePreviewComponent {
  protected readonly store = inject(PlannerStore);
}

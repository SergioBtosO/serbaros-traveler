import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  model,
  output,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { ZardButtonComponent } from '@/shared/components/button';
import {
  lucideArrowUp,
  lucideHouse,
  lucideList,
  lucideMapPinned,
  lucideMoon,
  lucideRows2,
} from '@ng-icons/lucide';
import { stopPinColor } from '../map-stops';
import { PlannerStore } from '../planner.store';
import { RouteBarComponent } from '../stops/route-bar.component';
import { RouteStyleComponent } from '../stops/route-style.component';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/** Tamaño del panel: solo la cabecera (mapa completo), media pantalla o completo (legacy l. 135–143). */
export type MapPanelSize = 'map' | 'half' | 'full';
export type MapPanelTab = 'stops' | 'origins';

interface LatLon {
  readonly lat: number;
  readonly lon: number;
}

const SIZES: readonly {
  readonly value: MapPanelSize;
  readonly label: string;
  readonly icon: 'lucideMapPinned' | 'lucideRows2' | 'lucideList';
}[] = [
  { value: 'map', label: 'Ver el mapa completo', icon: 'lucideMapPinned' },
  { value: 'half', label: 'Panel a media pantalla', icon: 'lucideRows2' },
  { value: 'full', label: 'Panel a pantalla completa', icon: 'lucideList' },
];

/** El tirador recorre los tamaños de menor a mayor y vuelve a empezar. */
export const MAP_PANEL_SIZES = SIZES;

const NEXT_SIZE: Readonly<Record<MapPanelSize, MapPanelSize>> = {
  map: 'half',
  half: 'full',
  full: 'map',
};

/**
 * Panel de la pestaña «Mapa» (legacy `#app-sidebar` con `data-sheet-state`, l. 120–143, y `focusCity`,
 * l. 6788): en la cabecera, las rutas del viaje para cambiar de una a otra; al abrirlo, pestañas
 * «Paradas» y «Orígenes», cada una con su casilla para verla en el mapa. Tocar un
 * nombre centra el mapa en él; en móvil, además, recoge el panel para dejar ver el mapa
 * (`revealMapForFocus`, l. 6745). En móvil es una hoja inferior y en escritorio, un panel lateral.
 */
@Component({
  selector: 'tr-map-panel',
  imports: [NgIcon, RouteBarComponent, RouteStyleComponent, ZardButtonComponent],
  viewProviders: [
    provideIcons({
      lucideArrowUp,
      lucideHouse,
      lucideList,
      lucideMapPinned,
      lucideMoon,
      lucideRows2,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './map-panel.component.html',
  host: { '[attr.data-size]': 'size()', 'data-testid': 'map-panel' },
})
export class MapPanelComponent {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(PlannerStore);
  readonly size = model<MapPanelSize>('half');
  readonly tab = model<MapPanelTab>('stops');
  readonly showStops = model(true);
  readonly showOrigins = model(true);
  readonly focusRequested = output<LatLon>();
  readonly editStopsClicked = output<void>();
  readonly editMembersClicked = output<void>();

  protected readonly sizes = SIZES;
  protected readonly selectedId = signal<string | null>(null);
  /** La lista se ha desplazado: se ofrece volver a su principio. */
  protected readonly listScrolled = signal(false);
  protected readonly stops = computed(() => {
    const stops = this.store.stops();
    return stops.map((stop, index) => ({
      id: stop.id,
      number: index + 1,
      name: stop.place.name,
      country: stop.place.countryNameEs,
      nights: stop.nights,
      point: stop.place.point,
      color: stopPinColor(index, stops.length),
    }));
  });
  protected readonly origins = this.store.mapOriginsSummary;

  protected nextSize(): void {
    this.size.set(NEXT_SIZE[this.size()]);
  }

  protected focus(id: string, point: LatLon | null): void {
    if (!point) return;
    this.selectedId.set(id);
    this.focusRequested.emit(point);
    if (isPhoneLayout()) this.size.set('map');
  }

  /** Flechas izquierda y derecha entre las dos pestañas (patrón APG «tabs»). */
  protected onTabKey(event: KeyboardEvent): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next: MapPanelTab = this.tab() === 'stops' ? 'origins' : 'stops';
    this.tab.set(next);
    const host = (event.currentTarget as HTMLElement).closest('[role=tablist]');
    host?.querySelector<HTMLElement>(`#map-panel-tab-${next}`)?.focus();
  }

  protected nightsLabel(nights: number): string {
    return `${nights} ${nights === 1 ? 'noche' : 'noches'}`;
  }
}

/** Como el legacy (`isPhoneLayout`): la hoja inferior se usa por debajo de `lg` (1024 px). */
export function isPhoneLayout(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(max-width: 1023.98px)').matches;
}

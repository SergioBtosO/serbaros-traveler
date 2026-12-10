import { InjectionToken } from '@angular/core';
import type { CountryShape } from './world-atlas';
import type { CountryHover, MapViewModel, MapViewport } from './map-view-model';

/** Intenciones que el mapa emite hacia la pantalla (ADR-004). */
export interface WorldMapCallbacks {
  countryClicked(key: string): void;
  /** Ratón o lápiz sobre un país (`null` al salir). El dedo no emite: no hay hover estable. */
  countryHovered(hover: CountryHover | null): void;
  /** Ratón o lápiz sobre el pin de una parada o de un origen (`key` = su `id`), o `null` al salir. */
  stopHovered(hover: CountryHover | null): void;
  /** Ratón o lápiz sobre la insignia de un tramo (`key` = `MapLeg.id`), o `null` al salir. */
  legHovered(hover: CountryHover | null): void;
  /** Clic o toque en un marcador de origen para mostrar su popover. */
  originClicked?(hover: CountryHover): void;
  viewportChanged(viewport: MapViewport): void;
}

/**
 * Puerto del motor del mapa (ADR-004, D-10). Angular es dueño del `<svg>` y de su ciclo de vida; el
 * motor solo dibuja dentro. Todas las llamadas tras `destroy()` se ignoran. Los adaptadores pasan la
 * batería `describeWorldMapRendererContract` (`features/planning/testing`).
 */
export interface WorldMapRenderer {
  mount(svg: SVGSVGElement, countries: readonly CountryShape[], callbacks: WorldMapCallbacks): void;
  /** Aplica el modelo. Cambiar de proyección restablece el zoom, como en el legacy (l. 11713). */
  render(model: MapViewModel): void;
  resize(width: number, height: number): void;
  zoomBy(factor: number): void;
  /** Vuelve a zoom 1 y, en el globo, a la rotación `[0, 0]` (legacy `zoom-reset`, l. 11696). */
  resetView(): void;
  /** Centra el mapa en un punto: lo gira en el globo y acerca en las planas (P14, `focusCity`). */
  focusOn(point: { readonly lat: number; readonly lon: number }): void;
  /** Encuadra la vista para mostrar todos los puntos indicados con margen cómodo. */
  fitBounds?(points: readonly { readonly lat: number; readonly lon: number }[]): void;
  /** Quita el dibujo, los listeners y las transiciones en curso. */
  destroy(): void;
}

export type WorldMapRendererFactory = () => WorldMapRenderer;

/** Fábrica del motor. La provee `WorldMapComponent`; los tests la sustituyen por un doble. */
export const WORLD_MAP_RENDERER = new InjectionToken<WorldMapRendererFactory>('WORLD_MAP_RENDERER');

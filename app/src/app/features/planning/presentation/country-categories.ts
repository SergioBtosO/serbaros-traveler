import {
  CATEGORY_COLORS,
  type CountryCategory,
  type PaintedCountry,
  type PaintStyle,
} from '../domain/painted-country';
import type { CountryTooltip } from './map/map-view-model';

/** Nombre de cada categoría (legacy `CATEGORIES`, l. 5442). */
export const CATEGORY_LABELS: Readonly<Record<CountryCategory, string>> = {
  visited: 'Visitado',
  wishlist: 'Próximo destino',
  favorite: 'Favorito',
  lived: 'Viví aquí',
  custom: 'Personalizado',
};

export interface BrushPreset extends PaintStyle {
  /** Nombre corto del botón. */
  readonly label: string;
}

/** Botones del pincel (legacy `#category-buttons`, l. 2366): nombre corto y color de cada categoría. */
export const BRUSH_PRESETS: readonly BrushPreset[] = [
  { category: 'visited', color: CATEGORY_COLORS.visited, label: 'Visitado' },
  { category: 'wishlist', color: CATEGORY_COLORS.wishlist, label: 'Próximo' },
  { category: 'favorite', color: CATEGORY_COLORS.favorite, label: 'Favorito' },
  { category: 'lived', color: CATEGORY_COLORS.lived, label: 'Viví aquí' },
];

export const DEFAULT_BRUSH: PaintStyle = {
  category: BRUSH_PRESETS[0].category,
  color: BRUSH_PRESETS[0].color,
};

/** Tooltip de un país (legacy `updateTooltipContent`, l. 6989). */
export function countryTooltip(
  nameEs: string,
  painted: PaintedCountry | undefined,
): CountryTooltip {
  return painted
    ? {
        title: nameEs,
        detail: `${CATEGORY_LABELS[painted.category]} • Clic para cambiar o quitar`,
        color: painted.color,
      }
    : { title: nameEs, detail: 'Sin seleccionar • Clic para pintar', color: null };
}

import { CATEGORY_COLORS, type CountryCategory, type PaintStyle } from '../domain/painted-country';

/** Nombre de cada categoría (legacy `CATEGORIES`, l. 5442). */
export const CATEGORY_LABELS: Readonly<Record<CountryCategory, string>> = {
  visited: 'Visitado',
  wishlist: 'Próximo destino',
  favorite: 'Favorito',
  lived: 'Viví aquí',
  custom: 'Personalizado',
};

/**
 * Color con el que se marca el país de una parada al añadirla (RN-30). En el Planificador ya no hay
 * pincel para elegir otro (decisión del PO, 11-dic-2026): los países solo se ven en Estadísticas.
 */
export const DEFAULT_BRUSH: PaintStyle = { category: 'visited', color: CATEGORY_COLORS.visited };

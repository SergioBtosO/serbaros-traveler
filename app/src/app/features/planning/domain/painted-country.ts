/**
 * Clave de país del mapa: id ISO numérico del TopoJSON como texto con ceros (`"040"`) o, si falta, el
 * nombre con `_` (legacy l. 6581). La resuelve el catálogo geográfico, no el dominio.
 */
export type CountryKey = string & { readonly __brand: 'CountryKey' };

export function parseCountryKey(value: string): CountryKey | null {
  const trimmed = value.trim();
  return trimmed ? (trimmed as CountryKey) : null;
}

/** Categorías de país (`CATEGORIES`, l. 5442). */
export const COUNTRY_CATEGORIES = ['visited', 'wishlist', 'favorite', 'lived', 'custom'] as const;
export type CountryCategory = (typeof COUNTRY_CATEGORIES)[number];

/** Color por defecto de cada categoría (legacy). La categoría `custom` admite cualquier color. */
export const CATEGORY_COLORS: Readonly<Record<CountryCategory, string>> = {
  visited: '#10b981',
  wishlist: '#f59e0b',
  favorite: '#f43f5e',
  lived: '#0ea5e9',
  custom: '#ec4899',
};

/** Pincel con el que se pinta: color y categoría (legacy `activeColor`/`activeCategory`). */
export interface PaintStyle {
  readonly color: string;
  readonly category: CountryCategory;
}

/** País pintado (RN-31). Guarda los nombres para la lista lateral sin depender del atlas. */
export interface PaintedCountry extends PaintStyle {
  readonly nameEs: string;
  readonly nameEn: string;
}

/** País que se pinta: clave y nombres (los aporta el catálogo geográfico). */
export interface CountryRef {
  readonly key: CountryKey;
  readonly nameEs: string;
  readonly nameEn: string;
}

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
export const isHexColor = (value: string): boolean => HEX_COLOR.test(value);
export const isCountryCategory = (value: unknown): value is CountryCategory =>
  typeof value === 'string' && (COUNTRY_CATEGORIES as readonly string[]).includes(value);

export type PaintedCountries = Readonly<Record<CountryKey, PaintedCountry>>;

export type ToggleCountryOutcome = 'painted' | 'recolored' | 'unpainted';

/**
 * Pinta, recolorea o desmarca un país (RN-31, `toggleCountry` l. 6694): si no está pintado, se pinta;
 * si lo está con el mismo color (sin distinguir mayúsculas), se desmarca; con otro color, se recolorea.
 */
export function togglePaintedCountry(
  countries: PaintedCountries,
  country: CountryRef,
  brush: PaintStyle,
): { countries: PaintedCountries; outcome: ToggleCountryOutcome } {
  const current = countries[country.key];
  if (current && current.color.toLowerCase() === brush.color.toLowerCase()) {
    const rest: Record<CountryKey, PaintedCountry> = { ...countries };
    delete rest[country.key];
    return { countries: rest, outcome: 'unpainted' };
  }
  const painted: PaintedCountry = {
    color: brush.color,
    category: brush.category,
    nameEs: country.nameEs,
    nameEn: country.nameEn,
  };
  return {
    countries: { ...countries, [country.key]: painted },
    outcome: current ? 'recolored' : 'painted',
  };
}

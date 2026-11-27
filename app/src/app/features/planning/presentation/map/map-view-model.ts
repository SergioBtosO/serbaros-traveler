/** Proyecciones del mapa (legacy `data-proj`, l. 2943–2950): Natural Earth (por defecto), Mercator y globo. */
export const MAP_PROJECTIONS = ['naturalEarth', 'mercator', 'orthographic'] as const;
export type MapProjection = (typeof MAP_PROJECTIONS)[number];

export const MAP_PROJECTION_LABELS: Readonly<Record<MapProjection, string>> = {
  naturalEarth: 'Natural Earth',
  mercator: 'Mercator',
  orthographic: 'Globo 3D',
};

/** Límites del zoom (legacy `scaleExtent([1, 18])`, l. 6101). */
export const MAP_ZOOM_MIN = 1;
export const MAP_ZOOM_MAX = 18;
/** Factor de los botones de acercar y alejar (legacy `zoom.scaleBy` 1,5, l. 11689). */
export const MAP_ZOOM_STEP = 1.5;

/**
 * Lo que el mapa tiene que pintar (ADR-004). Es inmutable y no conoce el motor.
 * TV1-025/026: proyección y países pintados. Las paradas, los orígenes y los tramos se añaden con
 * TV1-027 y TV1-028.
 */
export interface MapViewModel {
  readonly projection: MapProjection;
  /** Clave del país (`CountryKey`) → color hexadecimal ya validado por el dominio. */
  readonly paintedCountries: ReadonlyMap<string, string>;
}

/** Vista actual del mapa, para los controles (deshabilitar acercar o alejar en los límites). */
export interface MapViewport {
  readonly zoom: number;
  /** Rotación del globo en grados, `[longitud, latitud]`. En las proyecciones planas es `[0, 0]`. */
  readonly rotation: readonly [number, number];
}

/** País del mapa: su clave y su nombre en el atlas (inglés). */
export interface MapCountry {
  readonly key: string;
  readonly nameEn: string;
}

/** Puntero sobre un país, en píxeles relativos a la esquina del mapa (para colocar el tooltip). */
export interface CountryHover {
  readonly key: string;
  readonly x: number;
  readonly y: number;
}

/** Lo que muestra el tooltip de un país (legacy `updateTooltipContent`, l. 6989). */
export interface CountryTooltip {
  readonly title: string;
  readonly detail: string;
  /** Color del punto; `null` para el gris de «sin seleccionar». */
  readonly color: string | null;
}

/** Quien pinta el mapa decide qué dice el tooltip de cada país. */
export type CountryDescriber = (country: MapCountry) => CountryTooltip;

export const INITIAL_VIEWPORT: MapViewport = { zoom: MAP_ZOOM_MIN, rotation: [0, 0] };

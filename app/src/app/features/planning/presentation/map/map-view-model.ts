import type { TransportMode } from '@/shared/kernel/domain/transport-mode';

/** Proyecciones del mapa (legacy `data-proj`, l. 2943–2950): Natural Earth (por defecto), Mercator y globo. */
export const MAP_PROJECTIONS = ['naturalEarth', 'mercator', 'orthographic'] as const;
export type MapProjection = (typeof MAP_PROJECTIONS)[number];

export const MAP_PROJECTION_LABELS: Readonly<Record<MapProjection, string>> = {
  naturalEarth: 'Natural Earth',
  mercator: 'Mercator',
  orthographic: 'Globo 3D',
};

/**
 * Límites del zoom. El legacy llega a 18 (`scaleExtent([1, 18])`, l. 6101); aquí se llega a 300 para
 * separar paradas cercanas también en móvil, donde el mapa es más pequeño (Bruselas y Lovaina, a unos
 * 25 km). Los pines crecen poco al acercar.
 */
export const MAP_ZOOM_MIN = 1;
export const MAP_ZOOM_MAX = 300;
/** Factor de los botones de acercar y alejar (legacy `zoom.scaleBy` 1,5, l. 11689). */
export const MAP_ZOOM_STEP = 1.5;

/**
 * Pin de un lugar de la ruta (legacy `city-pin-group`, l. 6455). Las paradas en la misma ciudad
 * comparten pin: `repeated` dibuja el anillo de «visitada varias veces» (RN-26).
 */
export interface MapStop {
  /** Clave estable del pin (el lugar redondeado), para que D3 reutilice el nodo. */
  readonly id: string;
  readonly lat: number;
  readonly lon: number;
  readonly color: string;
  /** Segundo color cuando la misma ciudad es inicio (azul) y fin (violeta). */
  readonly endColor?: string;
  /** Texto junto al pin: el nombre y, si se repite, sus números de parada. */
  readonly label: string;
  readonly repeated: boolean;
  /** `true` si esta parada coincide con un origen del viaje (icono doble color). */
  readonly isOrigin?: boolean;
  readonly tooltip: CountryTooltip;
}

/** Punto geográfico de un tramo. */
export interface MapPoint {
  readonly lat: number;
  readonly lon: number;
}

/**
 * Tramo conectado de la ruta en edición (legacy `routeSegments`, l. 6197). Los tramos cortados (RN-29)
 * y los que unen dos paradas en el mismo sitio no llegan al mapa.
 */
export interface MapLeg {
  /** Clave estable: el `StopId` de la parada de llegada. */
  readonly id: string;
  readonly from: MapPoint;
  readonly to: MapPoint;
  /** Color ya resuelto según el modo de color de la ruta. */
  readonly color: string;
  /** Cuántas veces se ha recorrido ya este par de ciudades: separa los arcos de ida y vuelta. */
  readonly occurrence: number;
  /** Medio y color del transporte, para la insignia del centro del tramo y su icono (P14). */
  readonly transport: TransportMode;
  readonly transportColor: string;
  readonly tooltip: CountryTooltip;
}

/**
 * Origen del viaje en el mapa (legacy `origin-pin`, l. 14105; marca: ui/mapa/marcador-origen.svg):
 * una casa con su nombre y una línea punteada hasta la parada donde se unen sus integrantes.
 */
export interface MapOrigin {
  readonly id: string;
  readonly lat: number;
  readonly lon: number;
  readonly label: string;
  /** Número de integrantes que salen desde este origen (ej. `2` para `🏠 2`). */
  readonly count?: number;
  /** Parada donde se unen (o el destino); `null` si la ruta aún no tiene paradas. */
  readonly joinsAt: MapPoint | null;
  /** Parada desde donde regresan si difiere de `joinsAt`. */
  readonly returnsFrom?: MapPoint | null;
  /** Resumen de integrantes y transporte (ej. `Giovany, Ana · ✈️ Avión`). */
  readonly membersSummary?: string;
  /** Resumen de conexión (ej. `Se unen en Madrid · Regresan desde Lisboa`). */
  readonly connectionSummary?: string;
  readonly tooltip: CountryTooltip;
}

/** Cómo se dibujan las líneas (subconjunto de `RouteStyle` que necesita el motor). */
export interface MapRouteStyle {
  readonly curveStyle: 'arc' | 'geodesic' | 'straight';
  readonly dashStyle: 'animated' | 'dashed' | 'dotted' | 'solid';
  /** Grosor en píxeles de pantalla. */
  readonly width: number;
  /** Altura del arco, 0–85 (%). */
  readonly curvature: number;
  /** 0–1. */
  readonly opacity: number;
  readonly showArrows: boolean;
}

/**
 * Lo que el mapa tiene que pintar (ADR-004). Es inmutable y no conoce el motor.
 * TV1-025/026: proyección y países pintados. TV1-027: pines de las paradas. TV1-028: líneas de ruta.
 */
export interface MapViewModel {
  readonly projection: MapProjection;
  /** Clave del país (`CountryKey`) → color hexadecimal ya validado por el dominio. */
  readonly paintedCountries: ReadonlyMap<string, string>;
  readonly stops: readonly MapStop[];
  /** Tramos que se dibujan; vacío si «Ver ruta» está apagado. */
  readonly legs: readonly MapLeg[];
  readonly routeStyle: MapRouteStyle;
  /** Orígenes del viaje (TV1-029). */
  readonly origins: readonly MapOrigin[];
}

export const DEFAULT_MAP_ROUTE_STYLE: MapRouteStyle = {
  curveStyle: 'arc',
  dashStyle: 'animated',
  width: 2.2,
  curvature: 35,
  opacity: 0.9,
  showArrows: true,
};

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

/**
 * Puntero sobre un país o un pin (`key` = clave del país o `id` del pin), en píxeles relativos a la
 * esquina del mapa (para colocar el tooltip).
 */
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

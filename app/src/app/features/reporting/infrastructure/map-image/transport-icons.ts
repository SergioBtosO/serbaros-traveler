import {
  lucideBike,
  lucideBus,
  lucideCar,
  lucideFootprints,
  lucidePlane,
  lucideShip,
  lucideTrainFront,
} from '@ng-icons/lucide';

/** Elemento SVG de un icono con solo su geometría. */
export interface IconShape {
  readonly tag: string;
  readonly attrs: Readonly<Record<string, string>>;
}

const SHAPE = /<(path|circle|rect|line|polyline|ellipse)\s([^>]*?)\/?>/g;
const ATTR = /([a-z][a-z-]*)="([^"]*)"/g;
/** Solo geometría: nada de estilos, eventos ni enlaces del texto de origen. */
const GEOMETRY = new Set(['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2']);
GEOMETRY.add('width').add('height').add('points');

/**
 * Icono de lucide (cadena SVG estática del paquete, 24 × 24) como lista de formas, para dibujarlo
 * con D3 sin `innerHTML` (DR-12). El PNG lleva los iconos como `<path>`, no como glyphs de una fuente
 * (el legacy perdía los de Font Awesome al exportar, hexagonal §8.5). Es la misma técnica que
 * `transport-glyphs.ts` del Planificador, que reporting no puede importar (DR-07).
 */
export function iconShapes(svg: string): readonly IconShape[] {
  return [...svg.matchAll(SHAPE)].map(([, tag, rest]) => ({
    tag: tag!,
    attrs: Object.fromEntries(
      [...(rest ?? '').matchAll(ATTR)]
        .filter(([, name]) => GEOMETRY.has(name!))
        .map(([, name, value]) => [name!, value!]),
    ),
  }));
}

const ICONS: Readonly<Record<string, string>> = {
  plane: lucidePlane,
  train: lucideTrainFront,
  bus: lucideBus,
  car: lucideCar,
  moto: lucideBike,
  walk: lucideFootprints,
  ship: lucideShip,
};

/** Formas del icono de un medio de transporte; el avión si el medio no se conoce. */
export const transportIcon = (mode: string): readonly IconShape[] =>
  iconShapes(ICONS[mode] ?? lucidePlane);

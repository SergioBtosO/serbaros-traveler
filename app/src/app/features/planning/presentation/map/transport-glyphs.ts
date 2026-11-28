import {
  lucideBike,
  lucideBus,
  lucideCar,
  lucideFootprints,
  lucidePlane,
  lucideShip,
  lucideTrainFront,
} from '@ng-icons/lucide';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';

/** Elemento SVG de un icono, con sus atributos de geometría. */
export interface Glyph {
  readonly tag: 'path' | 'circle' | 'rect' | 'line' | 'polyline' | 'ellipse';
  readonly attrs: Readonly<Record<string, string>>;
}

const SHAPE = /<(path|circle|rect|line|polyline|ellipse)\s([^>]*?)\/?>/g;
const ATTR = /([a-z][a-z-]*)="([^"]*)"/g;
/** Solo geometría: nada de estilos, eventos ni enlaces del texto de origen. */
const GEOMETRY = new Set([
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'width',
  'height',
  'points',
]);

/**
 * Pasa un icono de lucide (cadena SVG estática del paquete, 24 × 24) a una lista de elementos con
 * su geometría, para dibujarlo con D3 sin `innerHTML` (DR-12, ADR-016).
 */
export function parseGlyphs(svg: string): readonly Glyph[] {
  return [...svg.matchAll(SHAPE)].map(([, tag, rest]) => ({
    tag: tag as Glyph['tag'],
    attrs: Object.fromEntries(
      [...(rest ?? '').matchAll(ATTR)]
        .filter(([, name]) => GEOMETRY.has(name!))
        .map(([, name, value]) => [name!, value!]),
    ),
  }));
}

/** Icono de cada medio dentro de la insignia del tramo (P14; el legacy usaba Font Awesome). */
export const TRANSPORT_GLYPHS: Readonly<Record<TransportMode, readonly Glyph[]>> = {
  plane: parseGlyphs(lucidePlane),
  train: parseGlyphs(lucideTrainFront),
  bus: parseGlyphs(lucideBus),
  car: parseGlyphs(lucideCar),
  moto: parseGlyphs(lucideBike),
  walk: parseGlyphs(lucideFootprints),
  ship: parseGlyphs(lucideShip),
};

/** Lado del pin en el que va su nombre. */
export type LabelSide = 'right' | 'left' | 'top' | 'bottom';

/** Pin con nombre, en píxeles de pantalla. */
export interface LabelCandidate {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** Radio del pin: ni el nombre de otro pin ni el propio pueden pisarlo. */
  readonly radius: number;
  readonly width: number;
  readonly height: number;
}

interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Orden en que se prueban los lados: el primero es el habitual. */
export const LABEL_SIDES: readonly LabelSide[] = ['right', 'left', 'top', 'bottom'];
/** Separación entre el pin y su nombre, en píxeles. */
export const LABEL_GAP = 2;

export function labelBox(item: LabelCandidate, side: LabelSide): Box {
  const { x, y, radius: r, width: w, height: h } = item;
  const g = LABEL_GAP;
  switch (side) {
    case 'right':
      return { left: x + r + g, top: y - h / 2, right: x + r + g + w, bottom: y + h / 2 };
    case 'left':
      return { left: x - r - g - w, top: y - h / 2, right: x - r - g, bottom: y + h / 2 };
    case 'top':
      return { left: x - w / 2, top: y - r - g - h, right: x + w / 2, bottom: y - r - g };
    case 'bottom':
      return { left: x - w / 2, top: y + r + g, right: x + w / 2, bottom: y + r + g + h };
  }
}

const overlaps = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const pinBox = ({ x, y, radius: r }: LabelCandidate): Box => ({
  left: x - r,
  top: y - r,
  right: x + r,
  bottom: y + r,
});

/**
 * Coloca los nombres sin que pisen otros pines ni otros nombres. Se colocan en orden, con `first`
 * (el pin seleccionado) delante; cada uno prueba los lados de `LABEL_SIDES` y se queda en el primero
 * libre. Si no hay ninguno libre, el nombre se oculta (`null`), salvo el de `first`, que va siempre
 * a su lado habitual.
 */
export function placeLabels(
  items: readonly LabelCandidate[],
  first: string | null = null,
): Map<string, LabelSide | null> {
  const ordered = [...items].sort((a, b) => Number(b.id === first) - Number(a.id === first));
  const pins = items.map((item) => ({ id: item.id, box: pinBox(item) }));
  const placed: Box[] = [];
  const sides = new Map<string, LabelSide | null>();
  for (const item of ordered) {
    const side =
      LABEL_SIDES.find((candidate) => {
        const box = labelBox(item, candidate);
        return (
          !placed.some((other) => overlaps(box, other)) &&
          !pins.some((pin) => pin.id !== item.id && overlaps(box, pin.box))
        );
      }) ?? (item.id === first ? LABEL_SIDES[0] : null);
    sides.set(item.id, side);
    if (side) placed.push(labelBox(item, side));
  }
  return sides;
}

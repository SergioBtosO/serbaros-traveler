import { labelBox, placeLabels, type LabelCandidate } from './map-label-layout';

const pin = (id: string, x: number, y = 0): LabelCandidate => ({
  id,
  x,
  y,
  radius: 5,
  width: 40,
  height: 10,
});

describe('placeLabels', () => {
  it('con sitio, todos los nombres van a la derecha', () => {
    const sides = placeLabels([pin('a', 0), pin('b', 200)]);
    expect([...sides.values()]).toEqual(['right', 'right']);
  });

  it('si a la derecha hay otro pin, el nombre va a la izquierda', () => {
    const sides = placeLabels([pin('a', 0), pin('b', 30)]);
    expect(sides.get('a')).toBe('left');
    expect(sides.get('b')).toBe('right');
  });

  it('un nombre no pisa otro nombre ya colocado', () => {
    // b y c en fila bajo a: el nombre de c no puede ir donde ya está el de b.
    const sides = placeLabels([pin('a', 0, 0), pin('b', 0, 60), pin('c', 50, 60)]);
    const boxes = (['b', 'c'] as const).map((id) =>
      labelBox(id === 'b' ? pin('b', 0, 60) : pin('c', 50, 60), sides.get(id)!),
    );
    expect(boxes[0].right <= boxes[1].left || boxes[1].right <= boxes[0].left).toBe(true);
  });

  it('si no cabe en ningún lado se oculta, salvo el pin seleccionado, que va delante', () => {
    // Cinco pines casi en el mismo punto: solo hay cuatro lados.
    const crowded = ['a', 'b', 'c', 'd', 'e'].map((id, i) => pin(id, i));
    expect([...placeLabels(crowded).values()]).toContain(null);
    const sides = placeLabels(crowded, 'e');
    expect(sides.get('e')).toBe('right');
  });
});

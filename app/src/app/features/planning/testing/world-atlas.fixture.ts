/**
 * Atlas sintético en formato TopoJSON para los tests del mapa: tres países cuadrados y uno sin
 * nombre, que se descarta. Los anillos van en sentido horario, como exige d3-geo. Es un objeto plano
 * (sin tipos de topojson) para no arrastrar el motor fuera de `presentation/map` (DR-11).
 */
export const WORLD_ATLAS_FIXTURE = {
  type: 'Topology',
  arcs: [
    [
      [0, 0],
      [0, 10],
      [10, 10],
      [10, 0],
      [0, 0],
    ],
    [
      [20, 0],
      [20, 10],
      [30, 10],
      [30, 0],
      [20, 0],
    ],
    [
      [-40, 20],
      [-40, 30],
      [-30, 30],
      [-30, 20],
      [-40, 20],
    ],
  ],
  objects: {
    countries: {
      type: 'GeometryCollection',
      geometries: [
        { type: 'Polygon', arcs: [[0]], id: '010', properties: { name: 'Alpha' } },
        { type: 'Polygon', arcs: [[1]], id: '020', properties: { name: 'Beta' } },
        { type: 'Polygon', arcs: [[2]], properties: { name: 'No Id Land' } },
        { type: 'Polygon', arcs: [[2]], id: '999', properties: {} },
      ],
    },
  },
};

/** Claves que deben salir del fixture: id con ceros o nombre con `_`. */
export const FIXTURE_COUNTRY_KEYS = ['010', '020', 'No_Id_Land'] as const;

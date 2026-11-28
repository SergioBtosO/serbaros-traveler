import { DEFAULT_ROUTE_STYLE } from '../domain/plan-settings';
import { editingRoute } from '../domain/trip-plan';
import { samplePlan } from '../testing/trip-plan-fixtures';
import { toMapLegs, toMapStops } from './map-stops';

const stops = () => editingRoute(samplePlan(1)).stops;

describe('toMapLegs (TV1-028)', () => {
  it('un tramo por parada después del destino, con su tooltip de transporte', () => {
    const legs = toMapLegs(stops(), DEFAULT_ROUTE_STYLE);
    expect(legs.map((l) => l.tooltip.title)).toEqual(['Tokio → Kioto', 'Kioto → Seúl']);
    expect(legs[0].tooltip.detail).toBe('Transporte: Auto');
    expect(legs.every((l) => l.color === DEFAULT_ROUTE_STYLE.color)).toBe(true);
  });

  it('sin «Ver ruta» no hay tramos; los cortados (RN-29) no se dibujan', () => {
    expect(toMapLegs(stops(), { ...DEFAULT_ROUTE_STYLE, showRoutes: false })).toEqual([]);
    const cut = stops().map((s, i) => (i === 2 ? { ...s, connectedFromPrev: false } : s));
    expect(toMapLegs(cut, DEFAULT_ROUTE_STYLE)).toHaveLength(1);
  });

  it('el color sigue al transporte o a la parada de llegada si la ruta lo pide', () => {
    const byTransport = toMapLegs(stops(), { ...DEFAULT_ROUTE_STYLE, colorMode: 'transport' });
    expect(byTransport.map((l) => l.color)).toEqual(['#84cc16', '#38bdf8']);
    const byTarget = toMapLegs(stops(), { ...DEFAULT_ROUTE_STYLE, colorMode: 'target' });
    expect(byTarget[0].color).toBe(stops()[1].paint.color);
  });

  it('ida y vuelta entre las mismas ciudades cuentan como 1.ª y 2.ª pasada', () => {
    const [tokyo, kyoto] = stops();
    const back = { ...tokyo, id: 'vuelta' as typeof tokyo.id };
    const legs = toMapLegs([tokyo, kyoto, back], DEFAULT_ROUTE_STYLE);
    expect(legs.map((l) => l.occurrence)).toEqual([1, 2]);
  });
});

describe('toMapStops (TV1-027)', () => {
  it('un pin por parada, con su número y su categoría', () => {
    expect(toMapStops(stops()).map((s) => s.tooltip.detail)).toEqual([
      'Parada #1 • Visitado • Clic para centrar',
      'Parada #2 • Visitado • Clic para centrar',
      'Parada #3 • Visitado • Clic para centrar',
    ]);
  });
});

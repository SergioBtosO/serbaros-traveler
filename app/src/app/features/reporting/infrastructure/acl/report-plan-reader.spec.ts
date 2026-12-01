import type { ReportPlan, ReportPlanStop } from '@/features/planning/public-api';
import type { Money } from '@/shared/kernel/domain/money';
import { toReportMap, toReportPlanData, toReportRoute } from './report-plan-reader';

const eur = (amountMinor: number): Money => ({ amountMinor, currency: 'EUR' });

const stop = (overrides: Partial<ReportPlanStop>): ReportPlanStop =>
  ({
    id: 's',
    name: 'Parada',
    countryNameEs: 'España',
    point: { lat: 40, lon: -3 },
    nights: 0,
    foodDays: 0,
    transportFromPrev: 'plane',
    connectedFromPrev: true,
    legKm: null,
    lodging: eur(0),
    food: eur(0),
    leg: null,
    ...overrides,
  }) as ReportPlanStop;

const PLAN = {
  tripId: 't1',
  currency: 'EUR',
  budgetTier: 'comfort',
  routeId: 'r1',
  routeName: 'Ruta 1',
  distanceKm: 900,
  nights: 3,
  connectedLegs: 1,
  routeColor: '#38bdf8',
  paintedCountries: [
    { key: '724', nameEs: 'España', color: '#10b981', category: 'visited' },
    { key: '620', nameEs: 'Portugal', color: '#f59e0b', category: 'wishlist' },
  ],
  stops: [
    stop({ name: 'Madrid', nights: 1, foodDays: 1, lodging: eur(10000), food: eur(3000) }),
    // Tarifa media half-even: 10001 / 2 = 5000,5 → 5000.
    stop({
      name: 'Lisboa',
      countryNameEs: 'Portugal',
      point: { lat: 38.7, lon: -9.1 },
      nights: 2,
      foodDays: 3,
      legKm: 503,
      lodging: eur(10001),
      food: eur(9000),
      leg: eur(12000),
    }),
    // Tramo cortado: no suma transporte ni se dibuja.
    stop({
      name: 'Oporto',
      countryNameEs: 'Portugal',
      point: { lat: 41.1, lon: -8.6 },
      connectedFromPrev: false,
    }),
  ],
} as unknown as ReportPlan;

describe('ACL de planning para el informe (TV1-037, D-49)', () => {
  it('suma los totales por persona y calcula las tarifas medias con half-even', () => {
    const route = toReportRoute(PLAN)!;
    expect(route.stops.map((s) => s.subtotal)).toEqual([eur(13000), eur(31001), eur(0)]);
    expect(route.stops[1]).toMatchObject({
      transport: { kind: 'leg', mode: 'Avión', km: 503, perPerson: eur(12000) },
      lodgingPerNight: eur(5000),
      foodPerDay: eur(3000),
    });
    expect(route.stops[0]!.transport).toEqual({ kind: 'start' });
    expect(route.stops[2]).toMatchObject({
      transport: { kind: 'disconnected' },
      lodgingPerNight: null,
      foodPerDay: null,
    });
    expect(route).toMatchObject({
      lodgingTotal: eur(20001),
      foodTotal: eur(12000),
      transportTotal: eur(12000),
      totalPerPerson: eur(44001),
      avgLodgingPerNight: eur(6667),
      connectedLegs: 1,
    });
    // La suma de las filas coincide con el total por persona.
    const rows = route.stops.reduce((sum, s) => sum + s.subtotal.amountMinor, 0);
    expect(rows).toBe(route.totalPerPerson.amountMinor);
  });

  it('sin paradas no hay ruta', () => {
    expect(toReportRoute({ ...PLAN, stops: [] })).toBeNull();
  });

  it('el mapa lleva los países, las paradas y solo los tramos conectados', () => {
    const map = toReportMap(PLAN);
    expect([...map.paintedCountries]).toEqual([
      ['724', '#10b981'],
      ['620', '#f59e0b'],
    ]);
    expect(map.stops.map((s) => s.label)).toEqual(['Madrid', 'Lisboa', 'Oporto']);
    expect(map.legs).toEqual([
      { from: { lat: 40, lon: -3 }, to: { lat: 38.7, lon: -9.1 }, mode: 'plane' },
    ]);
    expect(map.stats).toEqual({ countries: 2, totalCountries: 177, cities: 3, distanceKm: 900 });
  });

  it('traduce el estilo y las categorías', () => {
    const { section } = toReportPlanData(PLAN);
    expect(section.budgetTier).toBe('Confort');
    expect(section.paintedCountries.map((c) => c.category)).toEqual([
      'Visitado',
      'Próximo destino',
    ]);
  });
});

import fixture from '../../../../../../docs/testing/fixtures/legacy/localstorage-multitrip-v4.json';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal, type Money } from '@/shared/kernel/domain/money';
import type { Result } from '@/shared/kernel/domain/result';
import type { Instant } from '@/shared/kernel/domain/time';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { parseCountryKey, type CountryRef, type PaintStyle } from './painted-country';
import { DEFAULT_ROUTE_STYLE, defaultBudgetSettings } from './plan-settings';
import { copyRouteName, nextRouteName, parseRouteName, type Route } from './route';
import { routeDistanceKm, routeLegs, routeNights } from './route-metrics';
import { defaultNightsWhenMissing, visitNumber, type Place } from './stop';
import {
  addStop,
  agendaRoute,
  canAddRoute,
  clearPaintedCountries,
  copyTripPlan,
  createRoute,
  createTripPlan,
  deleteRoute,
  duplicateRoute,
  editingRoute,
  moveStop,
  removeStop,
  renameRoute,
  resetCustomRates,
  selectEditingRoute,
  setAgendaRoute,
  setBudgetSettings,
  setLegConnection,
  setStopCustomRates,
  setStopNights,
  setStopTransport,
  toggleCountry,
  updateRouteStyle,
  validateTripPlan,
  type TripPlan,
} from './trip-plan';

const AT = '2026-11-25T10:00:00.000Z' as Instant;
const VISITED: PaintStyle = { color: '#10b981', category: 'visited' };
const WISHLIST: PaintStyle = { color: '#f59e0b', category: 'wishlist' };
const ITALY: CountryRef = { key: parseCountryKey('380')!, nameEs: 'Italia', nameEn: 'Italy' };
const MEXICO: CountryRef = { key: parseCountryKey('484')!, nameEs: 'México', nameEn: 'Mexico' };

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}
const errorCode = <T>(result: Result<T>): string | null => (result.ok ? null : result.error.code);
const eur = (amount: number): Money => unwrap(moneyFromDecimal(amount, 'EUR'));

type LegacyStop = (typeof fixture.trips)[number]['routes'][number]['pinnedCities'][number] & {
  customLodgingCostEur?: number;
  customLegCostEur?: number;
};

const placeOf = (s: {
  name: string;
  countryEs: string;
  countryEn: string;
  lat: number;
  lon: number;
}): Place => ({
  name: s.name,
  countryKey: null,
  countryNameEs: s.countryEs,
  countryNameEn: s.countryEn,
  point: { lat: s.lat, lon: s.lon },
});

function newPlan(ids = new SequentialIdGenerator()): TripPlan {
  return unwrap(
    createTripPlan({
      tripId: ids.next() as TripId,
      firstRouteId: ids.next() as RouteId,
      createdAt: AT,
      budget: defaultBudgetSettings('EUR'),
      routeStyle: DEFAULT_ROUTE_STYLE,
      meta: newMetadata(AT),
    }),
  );
}

/**
 * Construye un plan con los comandos del dominio a partir del viaje A del fixture v4. Cada parada
 * recibe un StopId nuevo aunque el legacy repita ids entre «Ruta 2» y su copia (C7).
 */
function planFromFixture(): { plan: TripPlan; routeOf: Map<string, RouteId> } {
  const legacy = fixture.trips[0];
  const ids = new SequentialIdGenerator();
  let plan = newPlan(ids);
  const routeOf = new Map<string, RouteId>();
  legacy.routes.forEach((legacyRoute, index) => {
    let routeId = plan.routes[0].id;
    if (index > 0) {
      routeId = ids.next() as RouteId;
      plan = unwrap(createRoute(plan, { id: routeId, createdAt: AT }));
    }
    plan = unwrap(renameRoute(plan, routeId, legacyRoute.name));
    routeOf.set(legacyRoute.id, routeId);
    for (const s of legacyRoute.pinnedCities as LegacyStop[]) {
      const stopId = ids.next() as StopId;
      plan = unwrap(
        addStop(plan, routeId, {
          id: stopId,
          place: placeOf(s),
          paint: { color: s.color, category: s.category as 'visited' },
          nights: s.nights,
          transportFromPrev: s.transportFromPrev as TransportMode,
          connectedFromPrev: s.connectFromPrev,
        }),
      ).plan;
      if (s.customLodgingCostEur !== undefined || s.customLegCostEur !== undefined) {
        plan = unwrap(
          setStopCustomRates(plan, routeId, stopId, {
            lodging: s.customLodgingCostEur === undefined ? undefined : eur(s.customLodgingCostEur),
            leg: s.customLegCostEur === undefined ? undefined : eur(s.customLegCostEur),
          }),
        );
      }
    }
  });
  plan = unwrap(setAgendaRoute(plan, routeOf.get(legacy.agendaRouteId)!)).plan;
  plan = unwrap(selectEditingRoute(plan, routeOf.get(legacy.activeRouteId)!));
  return { plan, routeOf };
}

const names = (route: Route): string[] => route.stops.map((s) => s.place.name);

describe('TripPlan: contraste con el fixture v4 (viaje A, sintético)', () => {
  const { plan, routeOf } = planFromFixture();
  const ruta2 = plan.routes.find((r) => r.id === routeOf.get('route_1801002500000_r2xx'))!;

  it('3 rutas; la de agenda («Ruta 2») ≠ la de edición («Ruta 2 (copia)»)', () => {
    expect(plan.routes.map((r) => r.name)).toEqual(['Ruta 1', 'Ruta 2', 'Ruta 2 (copia)']);
    expect(agendaRoute(plan).name).toBe('Ruta 2');
    expect(editingRoute(plan).name).toBe('Ruta 2 (copia)');
    expect(canAddRoute(plan)).toBe(false);
    expect(validateTripPlan(plan).ok).toBe(true);
  });

  it('RN-26: ciudades repetidas con su número de visita', () => {
    expect(names(ruta2)).toEqual(['Roma', 'Florencia', 'Venecia', 'Florencia', 'Roma']);
    expect(ruta2.stops.map((_, i) => visitNumber(ruta2.stops, i))).toEqual([1, 1, 1, 2, 2]);
  });

  it('noches y tarifas personalizadas migradas a Money en EUR', () => {
    expect(routeNights(ruta2)).toBe(9);
    expect(ruta2.stops[0].customRates).toEqual({ lodging: eur(95) });
    expect(ruta2.stops[1].customRates).toEqual({ leg: eur(35) });
  });

  it('C7: los StopId son únicos en todo el plan aunque el legacy los compartiera', () => {
    const all = plan.routes.flatMap((r) => r.stops.map((s) => s.id));
    expect(new Set(all).size).toBe(all.length);
    // Reproducir el legacy (la copia con los ids del original) rompe la invariante.
    const shared: TripPlan = {
      ...plan,
      routes: plan.routes.map((r, i) =>
        i === 2 ? { ...r, stops: [ruta2.stops[0], ...r.stops.slice(1)] } : r,
      ),
    };
    expect(errorCode(validateTripPlan(shared))).toBe('STOP_ID_DUPLICATED');
  });

  it('RN-29: km de la ruta de agenda ≈ suma de tramos conectados', () => {
    const legs = routeLegs(ruta2);
    expect(legs).toHaveLength(4);
    expect(legs.every((l) => l.mode === 'train' && l.connected)).toBe(true);
    const total = routeDistanceKm(ruta2);
    expect(total).toBeCloseTo(
      legs.reduce((s, l) => s + l.distanceKm, 0),
      6,
    );
    const cut = unwrap(setLegConnection(plan, ruta2.id, ruta2.stops[2].id, false));
    const cutRoute = cut.routes.find((r) => r.id === ruta2.id)!;
    expect(routeDistanceKm(cutRoute)).toBeCloseTo(total - legs[1].distanceKm, 6);
  });
});

describe('Rutas (RN-22, RN-23, RN-25)', () => {
  it('RN-22: crea hasta 3 rutas y la nueva pasa a editarse', () => {
    const ids = new SequentialIdGenerator();
    let plan = newPlan(ids);
    expect(plan.routes.map((r) => r.name)).toEqual(['Ruta 1']);
    expect(plan.agendaRouteId).toBe(plan.editingRouteId);
    plan = unwrap(createRoute(plan, { id: ids.next() as RouteId, createdAt: AT }));
    plan = unwrap(createRoute(plan, { id: ids.next() as RouteId, createdAt: AT }));
    expect(plan.routes.map((r) => r.name)).toEqual(['Ruta 1', 'Ruta 2', 'Ruta 3']);
    expect(plan.editingRouteId).toBe(plan.routes[2].id);
    expect(plan.agendaRouteId).toBe(plan.routes[0].id);
    expect(errorCode(createRoute(plan, { id: ids.next() as RouteId, createdAt: AT }))).toBe(
      'ROUTE_LIMIT_REACHED',
    );
    expect(errorCode(createRoute(newPlan(), { id: plan.routes[0].id, createdAt: AT }))).toBe(
      'ROUTE_ID_DUPLICATED',
    );
  });

  it('RN-22: no se elimina la única ruta', () => {
    const plan = newPlan();
    expect(errorCode(deleteRoute(plan, plan.routes[0].id))).toBe('ROUTE_LAST_CANNOT_BE_DELETED');
  });

  it('RN-23: el nombre se limpia y se recorta a 40; vacío se rechaza', () => {
    expect(parseRouteName('  Ruta   costera ')).toEqual({ ok: true, value: 'Ruta costera' });
    expect(unwrap(parseRouteName('x'.repeat(50)))).toHaveLength(40);
    const plan = newPlan();
    expect(errorCode(renameRoute(plan, plan.routes[0].id, '   '))).toBe('ROUTE_NAME_REQUIRED');
    expect(errorCode(renameRoute(plan, 'nope' as RouteId, 'X'))).toBe('ROUTE_NOT_FOUND');
    expect(copyRouteName('y'.repeat(38))).toHaveLength(40);
  });

  it('nextRouteName reutiliza el primer «Ruta N» libre', () => {
    const route = (name: string) => ({ name }) as Route;
    expect(nextRouteName([route('Ruta 2')])).toBe('Ruta 1');
    expect(nextRouteName([route('Ruta 1'), route('Ruta 3')])).toBe('Ruta 2');
  });

  it('RN-24: cambiar la ruta de agenda emite AgendaRouteChanged; elegir la misma no', () => {
    const { plan } = planFromFixture();
    const same = unwrap(setAgendaRoute(plan, plan.agendaRouteId));
    expect(same).toEqual({ plan, event: null });
    const changed = unwrap(setAgendaRoute(plan, plan.routes[0].id));
    expect(changed.event).toEqual({
      type: 'AgendaRouteChanged',
      tripId: plan.tripId,
      routeId: plan.routes[0].id,
    });
    expect(changed.plan.editingRouteId).toBe(plan.editingRouteId);
    expect(errorCode(setAgendaRoute(plan, 'nope' as RouteId))).toBe('ROUTE_NOT_FOUND');
  });

  it('RN-25: borrar la ruta de agenda pasa la agenda a la primera restante y lo notifica', () => {
    const { plan } = planFromFixture();
    const { plan: next, event } = unwrap(deleteRoute(plan, plan.agendaRouteId));
    expect(next.routes.map((r) => r.name)).toEqual(['Ruta 1', 'Ruta 2 (copia)']);
    expect(agendaRoute(next).name).toBe('Ruta 1');
    expect(editingRoute(next).name).toBe('Ruta 2 (copia)');
    expect(event).toEqual({
      type: 'AgendaRouteChanged',
      tripId: plan.tripId,
      routeId: next.agendaRouteId,
    });
    expect(validateTripPlan(next).ok).toBe(true);
  });

  it('RN-25: borrar la ruta en edición pasa a editar la de agenda, sin evento', () => {
    const { plan } = planFromFixture();
    const { plan: next, event } = unwrap(deleteRoute(plan, plan.editingRouteId));
    expect(event).toBeNull();
    expect(next.editingRouteId).toBe(next.agendaRouteId);
    expect(validateTripPlan(next).ok).toBe(true);
  });
});

describe('Duplicar ruta (C7)', () => {
  it('genera StopIds nuevos, conserva el resto y devuelve el mapa original → copia', () => {
    const { plan } = planFromFixture();
    const base = unwrap(deleteRoute(plan, plan.editingRouteId)).plan;
    const source = agendaRoute(base);
    const ids = new SequentialIdGenerator();
    const fresh = () => `00000000-0000-4000-9000-${ids.next().slice(-12)}` as StopId;
    const { plan: next, stopIdMap } = unwrap(
      duplicateRoute(base, source.id, {
        id: '00000000-0000-4000-a000-000000000001' as RouteId,
        createdAt: AT,
        newStopId: fresh,
      }),
    );
    const copy = editingRoute(next);
    expect(copy.name).toBe('Ruta 2 (copia)');
    expect(copy.stops.map((s) => s.place)).toEqual(source.stops.map((s) => s.place));
    expect(copy.stops.map((s) => s.customRates)).toEqual(source.stops.map((s) => s.customRates));
    expect(copy.stops.some((s) => source.stops.some((o) => o.id === s.id))).toBe(false);
    expect([...stopIdMap.entries()]).toEqual(source.stops.map((s, i) => [s.id, copy.stops[i].id]));
    expect(validateTripPlan(next).ok).toBe(true);
  });

  it('rechaza un StopId nuevo que ya exista y respeta el máximo de rutas', () => {
    const { plan } = planFromFixture();
    const base = unwrap(deleteRoute(plan, plan.editingRouteId)).plan;
    const reused = agendaRoute(base).stops[0].id;
    const result = duplicateRoute(base, base.agendaRouteId, {
      id: 'r9' as RouteId,
      createdAt: AT,
      newStopId: () => reused,
    });
    expect(errorCode(result)).toBe('STOP_ID_DUPLICATED');
    expect(
      errorCode(
        duplicateRoute(plan, plan.agendaRouteId, {
          id: 'r9' as RouteId,
          createdAt: AT,
          newStopId: () => 's' as StopId,
        }),
      ),
    ).toBe('ROUTE_LIMIT_REACHED');
  });
});

describe('Paradas (RN-26 a RN-30, RN-37)', () => {
  const roma: Place = {
    name: 'Roma',
    countryKey: ITALY.key,
    countryNameEs: 'Italia',
    countryNameEn: 'Italy',
    point: { lat: 41.9028, lon: 12.4964 },
  };
  const florencia: Place = { ...roma, name: 'Florencia', point: { lat: 43.7696, lon: 11.2558 } };
  const cdmx: Place = {
    name: 'Ciudad de México',
    countryKey: MEXICO.key,
    countryNameEs: 'México',
    countryNameEn: 'Mexico',
    point: { lat: 19.4326, lon: -99.1332 },
  };
  const sid = (n: number) =>
    `00000000-0000-4000-8000-0000000005${String(n).padStart(2, '0')}` as StopId;

  function withStops(): TripPlan {
    let plan = newPlan();
    const r = plan.routes[0].id;
    plan = unwrap(addStop(plan, r, { id: sid(1), place: roma, paint: VISITED })).plan;
    plan = unwrap(addStop(plan, r, { id: sid(2), place: florencia, paint: VISITED })).plan;
    plan = unwrap(addStop(plan, r, { id: sid(3), place: cdmx, paint: VISITED })).plan;
    return plan;
  }

  it('RN-27 y RN-28: 2 noches por defecto; < 90 km auto, 90–450 km tren, > 450 km avión', () => {
    const route = withStops().routes[0];
    expect(route.stops.map((s) => s.nights)).toEqual([2, 2, 2]);
    expect(route.stops.map((s) => s.transportFromPrev)).toEqual(['plane', 'train', 'plane']);
    expect(route.stops.every((s) => s.connectedFromPrev)).toBe(true);
    expect([0, 1, 5].map(defaultNightsWhenMissing)).toEqual([0, 2, 2]);

    const pisa = {
      name: 'Pisa',
      countryKey: florencia.countryKey,
      countryNameEs: 'Italia',
      countryNameEn: 'Italy',
      point: { lat: 43.7228, lon: 10.4017 },
    };
    const near = unwrap(
      addStop(withStops(), route.id, { id: sid(4), place: pisa, paint: VISITED }),
    ).plan;
    const fiesole = {
      name: 'Fiesole',
      countryKey: florencia.countryKey,
      countryNameEs: 'Italia',
      countryNameEn: 'Italy',
      point: { lat: 43.8058, lon: 11.2944 },
    };
    const fromFlorencia = unwrap(
      addStop(
        unwrap(addStop(newPlan(), route.id, { id: sid(1), place: florencia, paint: VISITED })).plan,
        route.id,
        { id: sid(2), place: fiesole, paint: VISITED },
      ),
    ).plan;
    expect(fromFlorencia.routes[0].stops[1].transportFromPrev).toBe('car');
    expect(near.routes[0].stops[3].transportFromPrev).toBe('plane');
  });

  it('RN-26: repetir ciudad está permitido; el id no', () => {
    let plan = withStops();
    const r = plan.routes[0].id;
    plan = unwrap(
      addStop(plan, r, { id: sid(4), place: roma, paint: VISITED, transportFromPrev: 'ship' }),
    ).plan;
    expect(names(plan.routes[0])).toEqual(['Roma', 'Florencia', 'Ciudad de México', 'Roma']);
    expect(plan.routes[0].stops[3].transportFromPrev).toBe('ship');
    expect(visitNumber(plan.routes[0].stops, 3)).toBe(2);
    expect(errorCode(addStop(plan, r, { id: sid(1), place: roma, paint: VISITED }))).toBe(
      'STOP_ID_DUPLICATED',
    );
  });

  it('valida nombre, coordenadas, noches y pincel', () => {
    const plan = newPlan();
    const r = plan.routes[0].id;
    expect(
      errorCode(addStop(plan, r, { id: sid(1), place: { ...roma, name: ' ' }, paint: VISITED })),
    ).toBe('STOP_NAME_REQUIRED');
    expect(
      errorCode(
        addStop(plan, r, {
          id: sid(1),
          place: { ...roma, point: { lat: 99, lon: 0 } },
          paint: VISITED,
        }),
      ),
    ).toBe('GEO_LAT_OUT_OF_RANGE');
    expect(
      errorCode(addStop(plan, r, { id: sid(1), place: roma, paint: VISITED, nights: -1 })),
    ).toBe('STOP_NIGHTS_INVALID');
    expect(
      errorCode(
        addStop(plan, r, {
          id: sid(1),
          place: roma,
          paint: { color: 'rojo', category: 'visited' },
        }),
      ),
    ).toBe('PAINT_STYLE_INVALID');
  });

  it('RN-30: pintar al añadir pinta el país si no estaba, y no repinta uno pintado', () => {
    let plan = newPlan();
    const r = plan.routes[0].id;
    const first = unwrap(
      addStop(plan, r, { id: sid(1), place: roma, paint: WISHLIST }, { autoPaintCountry: ITALY }),
    );
    expect(first.paintedCountry).toBe(true);
    plan = first.plan;
    expect(plan.paintedCountries[ITALY.key]).toEqual({
      ...WISHLIST,
      nameEs: 'Italia',
      nameEn: 'Italy',
    });
    const second = unwrap(
      addStop(
        plan,
        r,
        { id: sid(2), place: florencia, paint: VISITED },
        { autoPaintCountry: ITALY },
      ),
    );
    expect(second.paintedCountry).toBe(false);
    expect(second.plan.paintedCountries[ITALY.key].color).toBe(WISHLIST.color);
    const off = unwrap(addStop(newPlan(), r, { id: sid(1), place: roma, paint: VISITED }));
    expect(off.plan.paintedCountries).toEqual({});
  });

  it('RN-37: cambiar el transporte borra la tarifa del tramo y vuelve a conectarlo', () => {
    let plan = withStops();
    const r = plan.routes[0].id;
    plan = unwrap(
      setStopCustomRates(plan, r, sid(2), { lodging: eur(80), food: eur(25), leg: eur(35) }),
    );
    plan = unwrap(setLegConnection(plan, r, sid(2), false));
    plan = unwrap(setStopTransport(plan, r, sid(2), 'train'));
    expect(plan.routes[0].stops[1]).toMatchObject({
      transportFromPrev: 'train',
      connectedFromPrev: true,
      customRates: { lodging: eur(80), food: eur(25) },
    });
    expect(plan.routes[0].stops[1].customRates.leg).toBeUndefined();
    expect(errorCode(setStopTransport(plan, r, sid(2), 'rocket' as TransportMode))).toBe(
      'TRANSPORT_MODE_INVALID',
    );
  });

  it('tarifas no negativas; resetCustomRates las quita de toda la ruta', () => {
    let plan = withStops();
    const r = plan.routes[0].id;
    expect(errorCode(setStopCustomRates(plan, r, sid(1), { food: eur(-1) }))).toBe(
      'CUSTOM_RATE_INVALID',
    );
    plan = unwrap(setStopCustomRates(plan, r, sid(1), { food: eur(20) }));
    plan = unwrap(resetCustomRates(plan, r));
    expect(plan.routes[0].stops.every((s) => Object.keys(s.customRates).length === 0)).toBe(true);
  });

  it('RN-29: el destino no tiene tramo; las noches son enteros ≥ 0', () => {
    const plan = withStops();
    const r = plan.routes[0].id;
    expect(errorCode(setLegConnection(plan, r, sid(1), false))).toBe('STOP_HAS_NO_LEG');
    expect(unwrap(setStopNights(plan, r, sid(1), 0)).routes[0].stops[0].nights).toBe(0);
    expect(errorCode(setStopNights(plan, r, sid(1), 1.5))).toBe('STOP_NIGHTS_INVALID');
    expect(errorCode(setStopNights(plan, r, sid(9), 1))).toBe('STOP_NOT_FOUND');
  });

  it('RN-17: al quitar el destino, la siguiente parada pasa a ser el destino; mover reordena', () => {
    let plan = withStops();
    const r = plan.routes[0].id;
    const moved = unwrap(moveStop(plan, r, sid(3), 0));
    expect(names(moved.routes[0])).toEqual(['Ciudad de México', 'Roma', 'Florencia']);
    expect(errorCode(moveStop(plan, r, sid(3), 3))).toBe('STOP_INDEX_OUT_OF_RANGE');
    plan = unwrap(removeStop(plan, r, sid(1)));
    expect(names(plan.routes[0])[0]).toBe('Florencia');
    expect(errorCode(removeStop(plan, r, sid(1)))).toBe('STOP_NOT_FOUND');
  });
});

describe('Países pintados (RN-31) y ajustes', () => {
  it('pinta, recolorea y, con el mismo color (sin distinguir mayúsculas), desmarca', () => {
    let plan = newPlan();
    let step = unwrap(toggleCountry(plan, ITALY, VISITED));
    expect(step.outcome).toBe('painted');
    plan = step.plan;
    step = unwrap(toggleCountry(plan, ITALY, WISHLIST));
    expect(step.outcome).toBe('recolored');
    expect(step.plan.paintedCountries[ITALY.key].category).toBe('wishlist');
    plan = step.plan;
    step = unwrap(toggleCountry(plan, ITALY, { color: '#F59E0B', category: 'custom' }));
    expect(step.outcome).toBe('unpainted');
    expect(step.plan.paintedCountries).toEqual({});
    plan = unwrap(
      toggleCountry(unwrap(toggleCountry(plan, MEXICO, VISITED)).plan, ITALY, VISITED),
    ).plan;
    expect(Object.keys(clearPaintedCountries(plan).paintedCountries)).toEqual([]);
  });

  it('presupuesto y estilo de ruta validados', () => {
    const plan = newPlan();
    expect(
      unwrap(setBudgetSettings(plan, { tier: 'comfort', displayCurrency: 'COP' })).budget,
    ).toEqual({ tier: 'comfort', displayCurrency: 'COP' });
    expect(
      errorCode(setBudgetSettings(plan, { tier: 'lujo' as 'mid', displayCurrency: 'EUR' })),
    ).toBe('BUDGET_TIER_INVALID');
    expect(
      unwrap(updateRouteStyle(plan, { ...DEFAULT_ROUTE_STYLE, colorMode: 'transport' })).routeStyle
        .colorMode,
    ).toBe('transport');
    expect(errorCode(updateRouteStyle(plan, { ...DEFAULT_ROUTE_STYLE, curvature: 90 }))).toBe(
      'ROUTE_STYLE_INVALID',
    );
    expect(errorCode(updateRouteStyle(plan, { ...DEFAULT_ROUTE_STYLE, opacity: 1.2 }))).toBe(
      'ROUTE_STYLE_INVALID',
    );
  });
});

describe('validateTripPlan (rehidratación)', () => {
  it('rechaza 0 o más de 3 rutas y referencias de ruta rotas (RN-22, RN-25)', () => {
    const { plan } = planFromFixture();
    expect(errorCode(validateTripPlan({ ...plan, routes: [] }))).toBe('ROUTE_COUNT_INVALID');
    expect(errorCode(validateTripPlan({ ...plan, routes: [...plan.routes, plan.routes[0]] }))).toBe(
      'ROUTE_COUNT_INVALID',
    );
    expect(errorCode(validateTripPlan({ ...plan, agendaRouteId: 'x' as RouteId }))).toBe(
      'ROUTE_REFERENCE_INVALID',
    );
    expect(errorCode(validateTripPlan({ ...plan, editingRouteId: 'x' as RouteId }))).toBe(
      'ROUTE_REFERENCE_INVALID',
    );
    const twoIds = {
      ...plan,
      routes: [plan.routes[0], { ...plan.routes[1], id: plan.routes[0].id }],
    };
    expect(errorCode(validateTripPlan(twoIds))).toBe('ROUTE_ID_DUPLICATED');
    const longName = {
      ...plan,
      routes: plan.routes.map((r, i) => (i ? r : { ...r, name: 'z'.repeat(41) })),
    };
    expect(errorCode(validateTripPlan(longName))).toBe('ROUTE_NAME_INVALID');
  });
});

describe('copyTripPlan (DuplicateTrip, C7)', () => {
  it('da ids nuevos a rutas y paradas, remapea agenda y edición y devuelve el mapa de paradas', () => {
    const { plan } = planFromFixture();
    const ids = new SequentialIdGenerator();
    const newId = () => `00000000-0000-4000-b000-${ids.next().slice(-12)}`;
    const meta = newMetadata('2026-11-26T09:00:00.000Z' as Instant);
    const tripId = '00000000-0000-4000-a000-000000000001' as TripId;
    const { plan: copy, stopIdMap } = unwrap(copyTripPlan(plan, { tripId, meta, newId }));
    expect(copy.tripId).toBe(tripId);
    expect(copy.meta).toBe(meta);
    expect(copy.routes.map((r) => r.name)).toEqual(plan.routes.map((r) => r.name));
    expect(agendaRoute(copy).name).toBe('Ruta 2');
    expect(editingRoute(copy).name).toBe('Ruta 2 (copia)');
    const originalIds = new Set([
      ...plan.routes.map((r) => r.id as string),
      ...plan.routes.flatMap((r) => r.stops.map((s) => s.id as string)),
    ]);
    const copyIds = [
      ...copy.routes.map((r) => r.id as string),
      ...copy.routes.flatMap((r) => r.stops.map((s) => s.id as string)),
    ];
    expect(copyIds.some((id) => originalIds.has(id))).toBe(false);
    expect(stopIdMap.size).toBe(plan.routes.reduce((n, r) => n + r.stops.length, 0));
    expect(copy.routes[1].stops.map((s) => s.id)).toEqual(
      plan.routes[1].stops.map((s) => stopIdMap.get(s.id)),
    );
    expect(copy.routes[1].stops.map((s) => s.customRates)).toEqual(
      plan.routes[1].stops.map((s) => s.customRates),
    );
    expect(copy.paintedCountries).toEqual(plan.paintedCountries);
    expect(validateTripPlan(copy).ok).toBe(true);
  });

  it('falla si el generador repite ids', () => {
    const { plan } = planFromFixture();
    const result = copyTripPlan(plan, {
      tripId: 't' as TripId,
      meta: newMetadata(AT),
      newId: () => 'mismo',
    });
    expect(errorCode(result)).toBe('ROUTE_ID_DUPLICATED');
  });
});

describe('validateTripPlan: forma de los datos externos (M4)', () => {
  const code = (plan: TripPlan): string | null => errorCode(validateTripPlan(plan));
  const withStop = (plan: TripPlan, patch: Record<string, unknown>): TripPlan =>
    ({
      ...plan,
      routes: plan.routes.map((r, i) =>
        i === 1 ? { ...r, stops: [{ ...r.stops[0], ...patch }, ...r.stops.slice(1)] } : r,
      ),
    }) as TripPlan;

  it('exige UUID en el viaje, las rutas y las paradas (los ids legacy no valen)', () => {
    const { plan } = planFromFixture();
    expect(code(plan)).toBeNull();
    expect(code({ ...plan, tripId: 'trip_1801000000000_qa7x' as TripId })).toBe('TRIP_ID_INVALID');
    const legacyRoute = plan.routes.map((r, i) =>
      i === 0 ? { ...r, id: 'route_1' as RouteId } : r,
    );
    expect(code({ ...plan, routes: legacyRoute })).toBe('ROUTE_ID_INVALID');
    expect(code(withStop(plan, { id: 'stop_1801001000000_rm001' }))).toBe('STOP_ID_INVALID');
    const badDate = plan.routes.map((r, i) =>
      i === 0 ? { ...r, createdAt: 'ayer' as Instant } : r,
    );
    expect(code({ ...plan, routes: badDate })).toBe('ROUTE_CREATED_AT_INVALID');
  });

  it('exige enumerados, colores y monedas conocidos', () => {
    const { plan } = planFromFixture();
    expect(code(withStop(plan, { transportFromPrev: 'rocket' }))).toBe('TRANSPORT_MODE_INVALID');
    expect(code(withStop(plan, { paint: { color: '#10b981', category: 'otra' } }))).toBe(
      'PAINT_STYLE_INVALID',
    );
    expect(code(withStop(plan, { paint: { color: 'verde', category: 'visited' } }))).toBe(
      'PAINT_STYLE_INVALID',
    );
    expect(
      code(withStop(plan, { customRates: { food: { amountMinor: 100, currency: 'XYZ' } } })),
    ).toBe('CUSTOM_RATE_INVALID');
    expect(
      code({ ...plan, budget: { tier: 'mid', displayCurrency: 'XYZ' } } as unknown as TripPlan),
    ).toBe('CURRENCY_INVALID');
    expect(
      code({ ...plan, budget: { tier: 'lujo', displayCurrency: 'EUR' } } as unknown as TripPlan),
    ).toBe('BUDGET_TIER_INVALID');
  });
});

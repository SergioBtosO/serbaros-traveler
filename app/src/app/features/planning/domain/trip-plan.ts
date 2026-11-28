import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { DomainEvent } from '@/shared/kernel/domain/domain-event';
import { isValidMetadata, type EntityMetadata } from '@/shared/kernel/domain/entity-metadata';
import { isCurrency } from '@/shared/kernel/domain/currency';
import { geoPoint } from '@/shared/kernel/domain/geo-point';
import { isUuid } from '@/shared/kernel/domain/id';
import type { RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import { isNegativeMoney, type Money } from '@/shared/kernel/domain/money';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { cleanText } from '@/shared/kernel/domain/text';
import { parseInstant, type Instant } from '@/shared/kernel/domain/time';
import { isTransportMode, type TransportMode } from '@/shared/kernel/domain/transport-mode';
import {
  isCountryCategory,
  isHexColor,
  togglePaintedCountry,
  type CountryRef,
  type PaintedCountries,
  type PaintStyle,
  type ToggleCountryOutcome,
} from './painted-country';
import {
  isBudgetTier,
  validateRouteStyle,
  type BudgetSettings,
  type RouteStyle,
} from './plan-settings';
import {
  copyRouteName,
  MAX_ROUTES,
  nextRouteName,
  parseRouteName,
  ROUTE_NAME_MAX,
  type Route,
} from './route';
import {
  DEFAULT_STOP_NIGHTS,
  isValidNights,
  suggestTransport,
  type CustomRates,
  type Place,
  type Stop,
} from './stop';

/**
 * Agregado **TripPlan** (Planning, domain-model §4.2). Su id es el `tripId`. Invariantes:
 * - de 1 a 3 rutas (RN-22);
 * - `agendaRouteId` (ruta de Reservas, Agenda y Balance) y `editingRouteId` (ruta del Planificador)
 *   apuntan siempre a rutas existentes (RN-25, C2);
 * - los `StopId` son únicos en todo el plan, también entre rutas (C7);
 * - añadir una parada puede pintar su país en la misma operación (RN-30).
 * Es inmutable y sus comandos no tocan `meta` (el caso de uso llama a `touch`).
 */
export interface TripPlan {
  readonly tripId: TripId;
  readonly routes: readonly Route[];
  readonly agendaRouteId: RouteId;
  readonly editingRouteId: RouteId;
  readonly paintedCountries: PaintedCountries;
  readonly budget: BudgetSettings;
  readonly routeStyle: RouteStyle;
  readonly meta: EntityMetadata;
}

/**
 * Evento de dominio (RN-24, RN-25): lo consume BookingGate (`invalidateRoute`, D-43) y la caché de
 * Agenda. Lo publican `SetAgendaRoute` y `DeleteRoute` dentro de su transacción (ADR-020).
 */
export const AGENDA_ROUTE_CHANGED = 'AgendaRouteChanged';
export interface AgendaRouteChanged extends DomainEvent {
  readonly type: typeof AGENDA_ROUTE_CHANGED;
  readonly tripId: TripId;
  readonly routeId: RouteId;
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

const fail = (code: string, message: string): Result<never, DomainError> =>
  err(domainError(code, message));

const agendaChanged = (plan: TripPlan): AgendaRouteChanged => ({
  type: AGENDA_ROUTE_CHANGED,
  tripId: plan.tripId,
  routeId: plan.agendaRouteId,
});

function findRoute(plan: TripPlan, routeId: RouteId): Result<Route, DomainError> {
  const route = plan.routes.find((r) => r.id === routeId);
  return route ? ok(route) : fail('ROUTE_NOT_FOUND', 'La ruta no existe en el plan');
}

const replaceRoute = (plan: TripPlan, route: Route): TripPlan => ({
  ...plan,
  routes: plan.routes.map((r) => (r.id === route.id ? route : r)),
});

const allStopIds = (plan: TripPlan): Set<StopId> =>
  new Set(plan.routes.flatMap((r) => r.stops.map((s) => s.id)));

// ---------------------------------------------------------------- creación

export interface CreateTripPlanInput {
  readonly tripId: TripId;
  /** Ruta inicial, vacía, que es a la vez la de agenda y la de edición. */
  readonly firstRouteId: RouteId;
  readonly createdAt: Instant;
  readonly budget: BudgetSettings;
  readonly routeStyle: RouteStyle;
  readonly meta: EntityMetadata;
}

/** Plan nuevo con «Ruta 1» vacía (legacy `normalizeTripObject`, l. 5634–5643). */
export function createTripPlan(input: CreateTripPlanInput): Result<TripPlan, DomainError> {
  const style = validateRouteStyle(input.routeStyle);
  if (!style.ok) return style;
  if (!isBudgetTier(input.budget.tier)) {
    return fail('BUDGET_TIER_INVALID', 'Estilo de presupuesto no válido');
  }
  return ok({
    tripId: input.tripId,
    routes: [{ id: input.firstRouteId, name: 'Ruta 1', createdAt: input.createdAt, stops: [] }],
    agendaRouteId: input.firstRouteId,
    editingRouteId: input.firstRouteId,
    paintedCountries: {},
    budget: input.budget,
    routeStyle: style.value,
    meta: input.meta,
  });
}

// ---------------------------------------------------------------- rutas

export const agendaRoute = (plan: TripPlan): Route =>
  plan.routes.find((r) => r.id === plan.agendaRouteId) ?? plan.routes[0];
export const editingRoute = (plan: TripPlan): Route =>
  plan.routes.find((r) => r.id === plan.editingRouteId) ?? plan.routes[0];
export const canAddRoute = (plan: TripPlan): boolean => plan.routes.length < MAX_ROUTES;

function checkNewRoute(plan: TripPlan, id: RouteId): Result<true, DomainError> {
  if (!canAddRoute(plan)) {
    return fail('ROUTE_LIMIT_REACHED', `Máximo ${MAX_ROUTES} rutas por viaje`);
  }
  return plan.routes.some((r) => r.id === id)
    ? fail('ROUTE_ID_DUPLICATED', 'Ya existe una ruta con ese id')
    : ok(true);
}

/** Crea una ruta vacía «Ruta N» y pasa a editarla (RN-22, legacy `createTripRoute('empty')`). */
export function createRoute(
  plan: TripPlan,
  input: { readonly id: RouteId; readonly createdAt: Instant },
): Result<TripPlan, DomainError> {
  const check = checkNewRoute(plan, input.id);
  if (!check.ok) return check;
  const route: Route = {
    id: input.id,
    name: nextRouteName(plan.routes),
    createdAt: input.createdAt,
    stops: [],
  };
  return ok({ ...plan, routes: [...plan.routes, route], editingRouteId: route.id });
}

/**
 * Duplica una ruta y pasa a editar la copia (legacy `createTripRoute('copy')`). Corrige C7: cada
 * parada copiada recibe un **StopId nuevo** de `newStopId`. `stopIdMap` relaciona original → copia.
 */
export function duplicateRoute(
  plan: TripPlan,
  sourceRouteId: RouteId,
  input: { readonly id: RouteId; readonly createdAt: Instant; readonly newStopId: () => StopId },
): Result<{ plan: TripPlan; stopIdMap: ReadonlyMap<StopId, StopId> }, DomainError> {
  const source = findRoute(plan, sourceRouteId);
  if (!source.ok) return source;
  const check = checkNewRoute(plan, input.id);
  if (!check.ok) return check;

  const taken = allStopIds(plan);
  const stopIdMap = new Map<StopId, StopId>();
  const stops: Stop[] = [];
  for (const stop of source.value.stops) {
    const id = input.newStopId();
    if (taken.has(id)) {
      return fail('STOP_ID_DUPLICATED', 'El id de parada nuevo ya existe en el plan');
    }
    taken.add(id);
    stopIdMap.set(stop.id, id);
    // La copia es una entidad nueva: no hereda el id legacy del original.
    const copy: Mutable<Stop> = { ...stop, id };
    delete copy.legacyId;
    stops.push(copy);
  }
  const route: Route = {
    id: input.id,
    name: copyRouteName(source.value.name),
    createdAt: input.createdAt,
    stops,
  };
  return ok({
    plan: { ...plan, routes: [...plan.routes, route], editingRouteId: route.id },
    stopIdMap,
  });
}

/** Renombra (RN-23): se recorta a 40; un nombre vacío da `ROUTE_NAME_REQUIRED` y la UI revierte. */
export function renameRoute(
  plan: TripPlan,
  routeId: RouteId,
  rawName: string,
): Result<TripPlan, DomainError> {
  const route = findRoute(plan, routeId);
  if (!route.ok) return route;
  const name = parseRouteName(rawName);
  if (!name.ok) return name;
  return ok(replaceRoute(plan, { ...route.value, name: name.value }));
}

/** Cambia la ruta en edición del Planificador. No afecta a Reservas, Agenda ni Balance. */
export function selectEditingRoute(
  plan: TripPlan,
  routeId: RouteId,
): Result<TripPlan, DomainError> {
  const route = findRoute(plan, routeId);
  return route.ok ? ok({ ...plan, editingRouteId: routeId }) : route;
}

/**
 * Elige la ruta de agenda (RN-24). Si cambia, emite `AgendaRouteChanged` (BookingGate pone
 * `routeApproved = false`). La confirmación «hay trabajo» la pide la presentación antes de llamar.
 */
export function setAgendaRoute(
  plan: TripPlan,
  routeId: RouteId,
): Result<{ plan: TripPlan; event: AgendaRouteChanged | null }, DomainError> {
  const route = findRoute(plan, routeId);
  if (!route.ok) return route;
  if (routeId === plan.agendaRouteId) return ok({ plan, event: null });
  const next = { ...plan, agendaRouteId: routeId };
  return ok({ plan: next, event: agendaChanged(next) });
}

/**
 * Elimina una ruta. Nunca la única (RN-22). Si era la de agenda, la agenda pasa a la primera restante
 * y se emite `AgendaRouteChanged` (RN-25). Si era la de edición, se pasa a editar la de agenda (paridad).
 */
export function deleteRoute(
  plan: TripPlan,
  routeId: RouteId,
): Result<{ plan: TripPlan; event: AgendaRouteChanged | null }, DomainError> {
  const route = findRoute(plan, routeId);
  if (!route.ok) return route;
  if (plan.routes.length <= 1) {
    return fail('ROUTE_LAST_CANNOT_BE_DELETED', 'No se puede eliminar la única ruta');
  }
  const routes = plan.routes.filter((r) => r.id !== routeId);
  const wasAgenda = routeId === plan.agendaRouteId;
  const agendaRouteId = wasAgenda ? routes[0].id : plan.agendaRouteId;
  const editingRouteId = routeId === plan.editingRouteId ? agendaRouteId : plan.editingRouteId;
  const next: TripPlan = { ...plan, routes, agendaRouteId, editingRouteId };
  return ok({ plan: next, event: wasAgenda ? agendaChanged(next) : null });
}

// ---------------------------------------------------------------- paradas

export interface AddStopInput {
  readonly id: StopId;
  readonly place: Place;
  readonly paint: PaintStyle;
  /** Por defecto 2 (RN-28). */
  readonly nights?: number;
  /** Por defecto, avión o auto según la distancia a la parada anterior (RN-27). */
  readonly transportFromPrev?: TransportMode;
  readonly connectedFromPrev?: boolean;
}

export interface AddStopOptions {
  /**
   * RN-30, «Pintar país al añadir»: el país de la parada, resuelto por el catálogo geográfico. Si se
   * indica y el país no estaba pintado, se pinta con el pincel de la parada en la misma operación.
   */
  readonly autoPaintCountry?: CountryRef | null;
}

function checkPlace(place: Place): Result<true, DomainError> {
  if (!cleanText(place.name)) return fail('STOP_NAME_REQUIRED', 'La parada necesita un nombre');
  const point = geoPoint(place.point.lat, place.point.lon);
  return point.ok ? ok(true) : point;
}

function checkPaint(paint: PaintStyle): Result<true, DomainError> {
  return isHexColor(paint.color) && isCountryCategory(paint.category)
    ? ok(true)
    : fail('PAINT_STYLE_INVALID', 'Color o categoría no válidos');
}

/** Añade una parada al final de la ruta (RN-26 a RN-28, RN-30). Repetir ciudad está permitido. */
export function addStop(
  plan: TripPlan,
  routeId: RouteId,
  input: AddStopInput,
  options: AddStopOptions = {},
): Result<{ plan: TripPlan; paintedCountry: boolean }, DomainError> {
  const route = findRoute(plan, routeId);
  if (!route.ok) return route;
  if (allStopIds(plan).has(input.id)) {
    return fail('STOP_ID_DUPLICATED', 'Ya existe una parada con ese id en el plan');
  }
  const place = checkPlace(input.place);
  if (!place.ok) return place;
  const paint = checkPaint(input.paint);
  if (!paint.ok) return paint;
  const nights = input.nights ?? DEFAULT_STOP_NIGHTS;
  if (!isValidNights(nights))
    return fail('STOP_NIGHTS_INVALID', 'Las noches deben ser un entero ≥ 0');
  if (input.transportFromPrev && !isTransportMode(input.transportFromPrev)) {
    return fail('TRANSPORT_MODE_INVALID', 'Medio de transporte no válido');
  }

  const previous = route.value.stops.at(-1);
  const stop: Stop = {
    id: input.id,
    place: { ...input.place, name: cleanText(input.place.name) },
    nights,
    transportFromPrev:
      input.transportFromPrev ?? suggestTransport(previous?.place.point ?? null, input.place.point),
    connectedFromPrev: input.connectedFromPrev ?? true,
    customRates: {},
    paint: input.paint,
  };
  let next = replaceRoute(plan, { ...route.value, stops: [...route.value.stops, stop] });

  const country = options.autoPaintCountry;
  const mustPaint = !!country && !plan.paintedCountries[country.key];
  if (country && mustPaint) {
    next = {
      ...next,
      paintedCountries: {
        ...next.paintedCountries,
        [country.key]: { ...input.paint, nameEs: country.nameEs, nameEn: country.nameEn },
      },
    };
  }
  return ok({ plan: next, paintedCountry: mustPaint });
}

function updateStop(
  plan: TripPlan,
  routeId: RouteId,
  stopId: StopId,
  change: (stop: Stop, index: number) => Result<Stop, DomainError>,
): Result<TripPlan, DomainError> {
  const route = findRoute(plan, routeId);
  if (!route.ok) return route;
  const index = route.value.stops.findIndex((s) => s.id === stopId);
  if (index < 0) return fail('STOP_NOT_FOUND', 'La parada no existe en la ruta');
  const changed = change(route.value.stops[index], index);
  if (!changed.ok) return changed;
  const stops = route.value.stops.map((s, i) => (i === index ? changed.value : s));
  return ok(replaceRoute(plan, { ...route.value, stops }));
}

/**
 * Quita una parada. Si era la 1.ª, la siguiente pasa a ser el destino (RN-17). Las referencias de los
 * integrantes a esa parada las resuelve `PresenceCalculator` con aviso (RN-18).
 */
export function removeStop(
  plan: TripPlan,
  routeId: RouteId,
  stopId: StopId,
): Result<TripPlan, DomainError> {
  const route = findRoute(plan, routeId);
  if (!route.ok) return route;
  if (!route.value.stops.some((s) => s.id === stopId)) {
    return fail('STOP_NOT_FOUND', 'La parada no existe en la ruta');
  }
  return ok(
    replaceRoute(plan, { ...route.value, stops: route.value.stops.filter((s) => s.id !== stopId) }),
  );
}

/** Mueve una parada a la posición `toIndex` (0 = destino). */
export function moveStop(
  plan: TripPlan,
  routeId: RouteId,
  stopId: StopId,
  toIndex: number,
): Result<TripPlan, DomainError> {
  const route = findRoute(plan, routeId);
  if (!route.ok) return route;
  const stops = [...route.value.stops];
  const from = stops.findIndex((s) => s.id === stopId);
  if (from < 0) return fail('STOP_NOT_FOUND', 'La parada no existe en la ruta');
  if (!Number.isSafeInteger(toIndex) || toIndex < 0 || toIndex >= stops.length) {
    return fail('STOP_INDEX_OUT_OF_RANGE', 'Posición de parada fuera de la ruta');
  }
  const [stop] = stops.splice(from, 1);
  stops.splice(toIndex, 0, stop);
  return ok(replaceRoute(plan, { ...route.value, stops }));
}

/** Noches de la parada: entero ≥ 0 (RN-28). */
export function setStopNights(
  plan: TripPlan,
  routeId: RouteId,
  stopId: StopId,
  nights: number,
): Result<TripPlan, DomainError> {
  return updateStop(plan, routeId, stopId, (stop) =>
    isValidNights(nights)
      ? ok({ ...stop, nights })
      : fail('STOP_NIGHTS_INVALID', 'Las noches deben ser un entero ≥ 0'),
  );
}

/**
 * Cambia el transporte del tramo que llega a la parada. Vuelve a conectar el tramo y **borra su tarifa
 * personalizada** para recalcularla con el nuevo medio (RN-37, `setStopTransport` l. 6895).
 */
export function setStopTransport(
  plan: TripPlan,
  routeId: RouteId,
  stopId: StopId,
  mode: TransportMode,
): Result<TripPlan, DomainError> {
  if (!isTransportMode(mode))
    return fail('TRANSPORT_MODE_INVALID', 'Medio de transporte no válido');
  return updateStop(plan, routeId, stopId, (stop) => {
    const customRates: Mutable<CustomRates> = { ...stop.customRates };
    delete customRates.leg;
    return ok({ ...stop, transportFromPrev: mode, connectedFromPrev: true, customRates });
  });
}

/** Corta o vuelve a conectar el tramo que llega a la parada (RN-29). La 1.ª parada no tiene tramo. */
export function setLegConnection(
  plan: TripPlan,
  routeId: RouteId,
  stopId: StopId,
  connected: boolean,
): Result<TripPlan, DomainError> {
  return updateStop(plan, routeId, stopId, (stop, index) =>
    index === 0
      ? fail('STOP_HAS_NO_LEG', 'El destino no tiene tramo de llegada')
      : ok({ ...stop, connectedFromPrev: connected }),
  );
}

const isValidRate = (rate: Money | undefined): boolean =>
  rate === undefined ||
  (Number.isSafeInteger(rate.amountMinor) && !isNegativeMoney(rate) && isCurrency(rate.currency));

/**
 * Tarifas personalizadas de la parada (RN-33). Sustituye las tres: una tarifa ausente vuelve al cálculo
 * automático. Se guardan en la moneda en que se escriben (D-13).
 */
export function setStopCustomRates(
  plan: TripPlan,
  routeId: RouteId,
  stopId: StopId,
  rates: CustomRates,
): Result<TripPlan, DomainError> {
  if (!isValidRate(rates.lodging) || !isValidRate(rates.food) || !isValidRate(rates.leg)) {
    return fail('CUSTOM_RATE_INVALID', 'Las tarifas no pueden ser negativas');
  }
  const clean: CustomRates = {
    ...(rates.lodging ? { lodging: rates.lodging } : {}),
    ...(rates.food ? { food: rates.food } : {}),
    ...(rates.leg ? { leg: rates.leg } : {}),
  };
  return updateStop(plan, routeId, stopId, (stop) => ok({ ...stop, customRates: clean }));
}

/** Quita todas las tarifas personalizadas de una ruta (`ResetCustomRates`). */
export function resetCustomRates(plan: TripPlan, routeId: RouteId): Result<TripPlan, DomainError> {
  const route = findRoute(plan, routeId);
  if (!route.ok) return route;
  const stops = route.value.stops.map((s) => ({ ...s, customRates: {} }));
  return ok(replaceRoute(plan, { ...route.value, stops }));
}

// ---------------------------------------------------------------- países y ajustes

/** Pinta, recolorea o desmarca un país (RN-31). */
export function toggleCountry(
  plan: TripPlan,
  country: CountryRef,
  brush: PaintStyle,
): Result<{ plan: TripPlan; outcome: ToggleCountryOutcome }, DomainError> {
  const paint = checkPaint(brush);
  if (!paint.ok) return paint;
  const result = togglePaintedCountry(plan.paintedCountries, country, brush);
  return ok({ plan: { ...plan, paintedCountries: result.countries }, outcome: result.outcome });
}

/** Desmarca todos los países. */
export const clearPaintedCountries = (plan: TripPlan): TripPlan => ({
  ...plan,
  paintedCountries: {},
});

/** Lo que borra «Limpiar todo el mapa» (M01), para el aviso. */
export interface ClearedMap {
  readonly countries: number;
  readonly stops: number;
}

/**
 * «Limpiar todo el mapa» (M01, legacy `modal-confirm`, l. 11734): desmarca todos los países y vacía
 * la ruta en edición, como el legacy hace con `selectedCountries` y `pinnedCities`. Las demás rutas,
 * su estilo y los ajustes del presupuesto no cambian.
 */
export function clearMap(plan: TripPlan): { plan: TripPlan; cleared: ClearedMap } {
  const route = editingRoute(plan);
  return {
    plan: replaceRoute(clearPaintedCountries(plan), { ...route, stops: [] }),
    cleared: { countries: Object.keys(plan.paintedCountries).length, stops: route.stops.length },
  };
}

export function setBudgetSettings(
  plan: TripPlan,
  budget: BudgetSettings,
): Result<TripPlan, DomainError> {
  return isBudgetTier(budget.tier)
    ? ok({ ...plan, budget })
    : fail('BUDGET_TIER_INVALID', 'Estilo de presupuesto no válido');
}

export function updateRouteStyle(plan: TripPlan, style: RouteStyle): Result<TripPlan, DomainError> {
  const valid = validateRouteStyle(style);
  return valid.ok ? ok({ ...plan, routeStyle: valid.value }) : valid;
}

// ---------------------------------------------------------------- copia del viaje

/**
 * Copia completa del plan para `DuplicateTrip` (ADR-019, C7): cada ruta y cada parada reciben un id
 * nuevo de `newId`, y `agendaRouteId`/`editingRouteId` se remapean. No se heredan los `legacyId`.
 * `stopIdMap` (original → copia) sirve para remapear el itinerario de los integrantes (`copyTrip`).
 */
export function copyTripPlan(
  plan: TripPlan,
  input: { readonly tripId: TripId; readonly meta: EntityMetadata; readonly newId: () => string },
): Result<{ plan: TripPlan; stopIdMap: ReadonlyMap<StopId, StopId> }, DomainError> {
  const routeIdMap = new Map<RouteId, RouteId>();
  const stopIdMap = new Map<StopId, StopId>();
  const routes: Route[] = plan.routes.map((route) => {
    const id = input.newId() as RouteId;
    routeIdMap.set(route.id, id);
    const stops = route.stops.map((stop) => {
      const stopId = input.newId() as StopId;
      stopIdMap.set(stop.id, stopId);
      const copy: Mutable<Stop> = { ...stop, id: stopId };
      delete copy.legacyId;
      return copy;
    });
    return { id, name: route.name, createdAt: input.meta.createdAt, stops };
  });
  const copy: TripPlan = {
    ...plan,
    tripId: input.tripId,
    routes,
    agendaRouteId: routeIdMap.get(plan.agendaRouteId) ?? routes[0].id,
    editingRouteId: routeIdMap.get(plan.editingRouteId) ?? routes[0].id,
    meta: input.meta,
  };
  if (new Set(routes.map((r) => r.id)).size !== routes.length) {
    return fail('ROUTE_ID_DUPLICATED', 'El generador de ids repitió un id de ruta');
  }
  const valid = validateTripPlan(copy);
  return valid.ok ? ok({ plan: copy, stopIdMap }) : valid;
}

// ---------------------------------------------------------------- rehidratación

/**
 * Comprueba todas las invariantes de un `TripPlan` rehidratado (repositorio, migrador o importación).
 * En particular rechaza los `StopId` compartidos entre rutas del legacy (C7): el migrador los remapea.
 */
export function validateTripPlan(plan: TripPlan): Result<TripPlan, DomainError> {
  if (!isUuid(plan.tripId)) return fail('TRIP_ID_INVALID', 'El id del viaje no es un UUID');
  if (!plan.routes.every((r) => isUuid(r.id))) {
    return fail('ROUTE_ID_INVALID', 'Una ruta no tiene un UUID');
  }
  if (!plan.routes.every((r) => parseInstant(r.createdAt))) {
    return fail('ROUTE_CREATED_AT_INVALID', 'Fecha de creación de ruta no válida');
  }
  if (!plan.routes.every((r) => r.stops.every((s) => isUuid(s.id)))) {
    return fail('STOP_ID_INVALID', 'Una parada no tiene un UUID');
  }
  if (!isCurrency(plan.budget.displayCurrency)) {
    return fail('CURRENCY_INVALID', 'Moneda no soportada');
  }
  if (plan.routes.length < 1 || plan.routes.length > MAX_ROUTES) {
    return fail('ROUTE_COUNT_INVALID', `Un plan tiene de 1 a ${MAX_ROUTES} rutas`);
  }
  const routeIds = new Set(plan.routes.map((r) => r.id));
  if (routeIds.size !== plan.routes.length) {
    return fail('ROUTE_ID_DUPLICATED', 'Hay rutas con el mismo id');
  }
  if (!routeIds.has(plan.agendaRouteId) || !routeIds.has(plan.editingRouteId)) {
    return fail('ROUTE_REFERENCE_INVALID', 'La ruta de agenda o la de edición no existe');
  }
  if (!isValidMetadata(plan.meta))
    return fail('TRIP_PLAN_METADATA_INVALID', 'Metadatos no válidos');

  const stopIds = new Set<StopId>();
  for (const route of plan.routes) {
    const name = cleanText(route.name);
    if (!name || name.length > ROUTE_NAME_MAX) {
      return fail('ROUTE_NAME_INVALID', 'Nombre de ruta vacío o de más de 40 caracteres');
    }
    for (const stop of route.stops) {
      if (stopIds.has(stop.id)) {
        return fail('STOP_ID_DUPLICATED', 'Hay paradas con el mismo id en el plan (C7)');
      }
      stopIds.add(stop.id);
      const place = checkPlace(stop.place);
      if (!place.ok) return place;
      const paint = checkPaint(stop.paint);
      if (!paint.ok) return paint;
      if (!isValidNights(stop.nights)) {
        return fail('STOP_NIGHTS_INVALID', 'Las noches deben ser un entero ≥ 0');
      }
      if (!isTransportMode(stop.transportFromPrev)) {
        return fail('TRANSPORT_MODE_INVALID', 'Medio de transporte no válido');
      }
      const rates = stop.customRates;
      if (!isValidRate(rates.lodging) || !isValidRate(rates.food) || !isValidRate(rates.leg)) {
        return fail('CUSTOM_RATE_INVALID', 'Las tarifas no pueden ser negativas');
      }
    }
  }
  for (const country of Object.values(plan.paintedCountries)) {
    const paint = checkPaint(country);
    if (!paint.ok) return paint;
  }
  if (!isBudgetTier(plan.budget.tier)) {
    return fail('BUDGET_TIER_INVALID', 'Estilo de presupuesto no válido');
  }
  const style = validateRouteStyle(plan.routeStyle);
  return style.ok ? ok(plan) : style;
}

import { ACCOUNT_TRIP_UNREADABLE, AccountTrips } from '@/shared/kernel/application/account-trips';
import { HasAgendaRouteWorkQuery } from '../application/agenda-route-work';
import { computed, inject, Injectable, signal } from '@angular/core';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { MemberId, OriginId, RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { Result } from '@/shared/kernel/domain/result';
import { normalizeForComparison } from '@/shared/kernel/domain/text';
import type { GeocoderScope, PlaceCandidate } from '../application/geocoder';
import type { PlanChange } from '../application/plan-editor';
import {
  AddRouteStop,
  MoveRouteStop,
  RemoveRouteStop,
  SetLegConnection,
  SetStopNights,
  SetStopTransport,
} from '../application/route-stop.use-cases';
import {
  CreateRoute,
  DeleteRoute,
  RenameRoute,
  SelectEditingRoute,
  SetAgendaRoute,
} from '../application/route.use-cases';
import { SearchPlacesQuery } from '../application/search-places.query';
import { ClearMap } from '../application/toggle-country.use-case';
import { UpdateRouteStyle } from '../application/update-route-style.use-case';
import { ConvertStopToOrigin } from '../application/convert-stop-to-origin.use-case';
import {
  TripOrigins,
  type OriginPreferencesView,
  type OriginView,
  type TripOriginsSnapshot,
} from '../application/trip-origins';
import { DEFAULT_ROUTE_STYLE, type RouteStyle } from '../domain/plan-settings';
import { GetTripPlanQuery } from '../application/trip-plan.use-cases';
import { countryNameEs } from '../domain/country-names-es';
import {
  type CountryKey,
  type CountryRef,
  type PaintedCountries,
  type PaintStyle,
} from '../domain/painted-country';
import type { Place, Stop } from '../domain/stop';
import { MAX_ROUTES, type Route } from '../domain/route';
import { routeDistanceKm, routeNights } from '../domain/route-metrics';
import { agendaRoute, canAddRoute, editingRoute, type TripPlan } from '../domain/trip-plan';
import { DEFAULT_BRUSH } from './country-categories';
import { timesInRoute, toMapLegs, toMapRouteStyle, toMapStops } from './map-stops';
import { locateCountry } from './map/locate-country';
import type { CountryDescriber, MapCountry, MapOrigin } from './map/map-view-model';
import { WORLD_ATLAS_LOADER, type CountryShape } from './map/world-atlas';
import { planErrorMessage } from './planning-messages';
import { TRANSPORT_LABELS } from './transport-modes';

/** País del atlas con su nombre en español, para la lista y el buscador. */
export interface PlannerCountry extends MapCountry {
  readonly nameEs: string;
  /** Nombres en español e inglés normalizados, para buscar sin tildes ni mayúsculas. */
  readonly search: string;
}

/** Resultados del buscador de ciudades: lista rápida mientras se escribe, o el mundo (Nominatim). */
export interface PlaceSearch {
  readonly scope: GeocoderScope;
  readonly status: 'idle' | 'loading' | 'done' | 'degraded' | 'error';
  readonly results: readonly PlaceCandidate[];
}

/** Tarjeta de una ruta en la barra de rutas (legacy `renderRouteVariantsBar`, l. 13470). */
export interface RouteCard {
  readonly id: RouteId;
  readonly name: string;
  readonly stops: number;
  readonly nights: number;
  readonly km: number;
  readonly editing: boolean;
  readonly agenda: boolean;
}

const NO_SEARCH: PlaceSearch = { scope: 'popular', status: 'idle', results: [] };
const NO_STOPS: readonly Stop[] = [];

const TRANSPORT_EMOJI: Readonly<Record<TransportMode, string>> = {
  plane: '✈️',
  train: '🚆',
  bus: '🚌',
  car: '🚗',
  moto: '🏍️',
  walk: '🚶',
  ship: '🚢',
};

export interface StopMemberBadge {
  readonly kind: 'join' | 'leave';
  readonly memberName: string;
}

/**
 * Estado del Planificador (TV1-027) con Signals. Solo invoca casos de uso: no conoce el almacenamiento.
 * Los cambios del plan se encadenan, así dos clics seguidos no chocan al guardar (O2).
 */
@Injectable()
export class PlannerStore {
  private readonly accounts = inject(AccountTrips, { optional: true });
  private readonly getPlan = inject(GetTripPlanQuery);
  private readonly clearMapCommand = inject(ClearMap);
  private readonly addRouteStop = inject(AddRouteStop);
  private readonly removeRouteStop = inject(RemoveRouteStop);
  private readonly moveRouteStop = inject(MoveRouteStop);
  private readonly setStopNights = inject(SetStopNights);
  private readonly setStopTransport = inject(SetStopTransport);
  private readonly setLegConnection = inject(SetLegConnection);
  private readonly createRouteCommand = inject(CreateRoute);
  private readonly renameRouteCommand = inject(RenameRoute);
  private readonly selectEditingRoute = inject(SelectEditingRoute);
  private readonly setAgendaRoute = inject(SetAgendaRoute);
  private readonly deleteRouteCommand = inject(DeleteRoute);
  private readonly agendaRouteWork = inject(HasAgendaRouteWorkQuery);
  private readonly updateRouteStyleCommand = inject(UpdateRouteStyle);
  private readonly tripOrigins = inject(TripOrigins);
  private readonly convertStopToOrigin = inject(ConvertStopToOrigin);
  private readonly searchPlaces = inject(SearchPlacesQuery);
  private readonly loadAtlas = inject(WORLD_ATLAS_LOADER);

  private tripId: TripId | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private searchRun = 0;
  private readonly pendingWrites = signal(0);
  private readonly removingStops = signal<ReadonlySet<StopId>>(new Set());
  /** `true` mientras hay una escritura del plan en curso en IndexedDB. */
  readonly saving = computed(() => this.pendingWrites() > 0);

  isRemovingStop(stopId: StopId): boolean {
    return this.removingStops().has(stopId);
  }
  private shapes: readonly CountryShape[] = [];
  /**
   * Carga del atlas en curso o hecha. Es una bandera interna y no la señal `countries`: si `open()`
   * leyera la señal, el `effect` que lo llama se suscribiría a ella y volvería a abrir el plan al
   * llegar el atlas, borrando la búsqueda y el aviso en pantalla (M1, segunda revisión de S04).
   */
  private atlas: Promise<void> | null = null;

  private readonly plan = signal<TripPlan | null>(null);
  readonly countries = signal<readonly PlannerCountry[]>([]);
  readonly brush = signal<PaintStyle>(DEFAULT_BRUSH);
  /** RN-30, «Pintar país al añadir» (legacy `autoPaintCountry`, activado por defecto). */
  readonly autoPaint = signal(true);
  readonly search = signal<PlaceSearch>(NO_SEARCH);
  /** «Añadir ciudad como»: parada de la ruta u origen donde viven integrantes (legacy, l. 2672). */
  readonly addMode = signal<'stop' | 'origin'>('stop');
  /** Orígenes del viaje y dónde vive cada integrante (Trip Management, por su ACL). */
  readonly origins = signal<TripOriginsSnapshot | null>(null);
  /** Último cambio, para la región `aria-live` (legacy `showToast`). */
  readonly announcement = signal('');
  readonly error = signal<string | null>(null);
  readonly agendaRouteApproved = signal(false);

  readonly painted = computed<PaintedCountries>(() => this.plan()?.paintedCountries ?? {});
  /** Paradas de la ruta en edición (C2). */
  readonly stops = computed(() => {
    const plan = this.plan();
    return plan ? editingRoute(plan).stops : NO_STOPS;
  });
  readonly mapStops = computed(() => {
    const stops = toMapStops(this.stops());
    const snapshot = this.origins();
    if (!snapshot) return stops;
    const activeOriginIds = new Set(
      snapshot.members
        .map((m) => m.livesIn)
        .filter((id): id is OriginId => id !== null && id !== 'destination'),
    );
    const origins = snapshot.origins.filter((o) => activeOriginIds.has(o.id));
    const hasDestinationResidents = snapshot.members.some((m) => m.livesIn === 'destination');
    const firstStop = this.stops()[0];
    return stops.map((stop) => {
      const matchesOrigin = origins.some(
        (o) =>
          (o.point &&
            Math.abs(o.point.lat - stop.lat) < 0.02 &&
            Math.abs(o.point.lon - stop.lon) < 0.02) ||
          normalizeForComparison(o.name) ===
            normalizeForComparison(stop.label.replace(/\s*\([^)]*\)$/, '')),
      );
      const isDestinationOrigin =
        hasDestinationResidents &&
        firstStop !== undefined &&
        Math.abs(firstStop.place.point.lat - stop.lat) < 0.001 &&
        Math.abs(firstStop.place.point.lon - stop.lon) < 0.001;
      return matchesOrigin || isDestinationOrigin ? { ...stop, isOrigin: true } : stop;
    });
  });
  /** Paradas de la ruta de agenda (C2): dónde se unen y dejan la ruta los integrantes (C11). */
  readonly agendaStops = computed(() => {
    const plan = this.plan();
    return plan ? agendaRoute(plan).stops : NO_STOPS;
  });
  /**
   * Casas de los orígenes en el mapa con una línea punteada hasta donde se unen y desde donde
   * regresan, más resumen de integrantes y transporte para el popover.
   */
  readonly mapOrigins = computed<readonly MapOrigin[]>(() => {
    const stops = this.stops();
    const snapshot = this.origins();
    if (!snapshot) return [];
    return snapshot.origins.flatMap((origin) => {
      if (!origin.point) return [];
      const residents = snapshot.members.filter((m) => m.livesIn === origin.id);
      if (residents.length === 0) return [];
      const joinTarget =
        stops.find((s) => s.id === origin.preferences.joinStopId) ?? stops[0] ?? null;
      const leaveTarget =
        stops.find((s) => s.id === origin.preferences.leaveStopId) ?? stops.at(-1) ?? null;

      const isRouteStart =
        stops[0] !== undefined &&
        joinTarget?.id === stops[0].id &&
        normalizeForComparison(origin.name) === normalizeForComparison(stops[0].place.name);
      const mode =
        residents.find((m) => m.arrivalMode)?.arrivalMode ??
        origin.preferences.arrivalMode ??
        'plane';
      const modeText = isRouteStart
        ? 'Local'
        : `${TRANSPORT_EMOJI[mode]} ${TRANSPORT_LABELS[mode]}`;
      const membersSummary = `${residents.map((m) => m.name).join(', ')} · ${modeText}`;

      const joinName = joinTarget?.place.name;
      const leaveName = leaveTarget?.place.name;
      const connectionParts: string[] = [];
      if (joinName) connectionParts.push(`Se unen en ${joinName}`);
      if (leaveName) connectionParts.push(`Regresan desde ${leaveName}`);

      return [
        {
          id: origin.id,
          lat: origin.point.lat,
          lon: origin.point.lon,
          label: origin.name,
          count: residents.length,
          joinsAt: joinTarget ? joinTarget.place.point : null,
          returnsFrom: leaveTarget ? leaveTarget.place.point : null,
          membersSummary,
          connectionSummary: connectionParts.join(' · '),
          tooltip: {
            title: origin.countryName ? `${origin.name} (${origin.countryName})` : origin.name,
            detail: membersSummary,
            color: '#f59e0b',
          },
        },
      ];
    });
  });

  /** Lista legible de orígenes para mostrar debajo del mapa cuando el toggle «Orígenes» está activo. */
  readonly mapOriginsSummary = computed(() => {
    const stops = this.stops();
    const snapshot = this.origins();
    if (!snapshot) return [];
    const items = this.mapOrigins().map((o) => ({
      id: o.id,
      name: o.label,
      count: o.count ?? 0,
      point: { lat: o.lat, lon: o.lon } as { lat: number; lon: number } | null,
      membersSummary: o.membersSummary ?? '',
      connectionSummary: o.connectionSummary ?? '',
      isDestination: false,
    }));
    const destMembers = snapshot.members.filter((m) => m.livesIn === 'destination');
    if (destMembers.length > 0) {
      const first = stops[0];
      items.unshift({
        id: 'destination',
        name: first ? `${first.place.name} (destino)` : 'El destino',
        count: destMembers.length,
        point: first ? first.place.point : null,
        membersSummary: `${destMembers.map((m) => m.name).join(', ')} · Local`,
        connectionSummary: first ? `Punto de encuentro en ${first.place.name}` : '',
        isDestination: true,
      });
    }
    return items;
  });
  /** Insignias discretas por parada cuando algún integrante se une o sale en parada intermedia. */
  readonly stopMemberBadges = computed<ReadonlyMap<string, readonly StopMemberBadge[]>>(() => {
    const stops = this.stops();
    const snapshot = this.origins();
    const map = new Map<string, StopMemberBadge[]>();
    if (!snapshot || stops.length === 0) return map;
    const firstId = stops[0]?.id;
    const lastId = stops.at(-1)?.id;
    for (const member of snapshot.members) {
      if (member.joinStopId && member.joinStopId !== firstId) {
        const list = map.get(member.joinStopId) ?? [];
        list.push({ kind: 'join', memberName: member.name });
        map.set(member.joinStopId, list);
      }
      if (member.leaveStopId && member.leaveStopId !== lastId) {
        const list = map.get(member.leaveStopId) ?? [];
        list.push({ kind: 'leave', memberName: member.name });
        map.set(member.leaveStopId, list);
      }
    }
    return map;
  });

  /** Ciudades de otras rutas del viaje para reutilizarlas en un toque al editar Ruta 2 o Ruta 3. */
  readonly otherRoutePlaces = computed<readonly Place[]>(() => {
    const plan = this.plan();
    if (!plan || plan.routes.length <= 1 || plan.editingRouteId === plan.routes[0]?.id) return [];
    const currentStops = this.stops();
    const seen = new Set<string>();
    const out: Place[] = [];
    for (const route of plan.routes) {
      if (route.id === plan.editingRouteId) continue;
      for (const stop of route.stops) {
        const key = `${stop.place.name.toLowerCase()}_${stop.place.point.lat.toFixed(2)}_${stop.place.point.lon.toFixed(2)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (timesInRoute(currentStops, stop.place) === 0) {
          out.push(stop.place);
        }
      }
    }
    return out;
  });
  /** Ajustes mientras se arrastra un control: el mapa los muestra antes de guardarlos. */
  private readonly styleDraft = signal<RouteStyle | null>(null);
  /** Cómo se dibujan las líneas (legacy `routeConfig` + `showRoutes`). */
  readonly routeStyle = computed(
    () => this.styleDraft() ?? this.plan()?.routeStyle ?? DEFAULT_ROUTE_STYLE,
  );
  readonly mapLegs = computed(() => toMapLegs(this.stops(), this.routeStyle()));
  readonly mapRouteStyle = computed(() => toMapRouteStyle(this.routeStyle()));
  readonly maxRoutes = MAX_ROUTES;
  /** Rutas del plan (RN-22). Sin plan todavía, el viaje tiene «Ruta 1» vacía, que se crea al editar. */
  readonly routes = computed<readonly RouteCard[]>(() => {
    const plan = this.plan();
    if (!plan) {
      return [
        {
          id: 'default-route-1' as RouteId,
          name: 'Ruta 1',
          stops: 0,
          nights: 0,
          km: 0,
          editing: true,
          agenda: true,
        },
      ];
    }
    return plan.routes.map((route: Route) => ({
      id: route.id,
      name: route.name,
      stops: route.stops.length,
      nights: routeNights(route),
      km: Math.round(routeDistanceKm(route)),
      editing: route.id === plan.editingRouteId,
      agenda: route.id === plan.agendaRouteId,
    }));
  });
  readonly editingRouteCard = computed(() => this.routes().find((r) => r.editing) ?? null);
  readonly canAddRoute = computed(() => {
    const plan = this.plan();
    return !plan || canAddRoute(plan);
  });
  /** Tooltip de un país en el mapa: su nombre en español. En el Planificador no se pintan países. */
  readonly describe: CountryDescriber = (country) => ({
    title: countryNameEs(country.nameEn),
    detail: '',
    color: null,
  });

  /** Abre el plan de un viaje. Sin plan (viaje recién creado), empieza vacío. */
  async open(tripId: TripId): Promise<void> {
    this.tripId = tripId;
    this.error.set(null);
    this.announcement.set('');
    this.search.set(NO_SEARCH);
    void this.loadCountries();
    this.origins.set(null);
    void this.tripOrigins.snapshot(tripId).then(
      (snapshot) => this.tripId === tripId && this.origins.set(snapshot),
      () => undefined,
    );
    try {
      const [plan, approved] = await Promise.all([
        this.getPlan.execute(tripId),
        this.agendaRouteWork.isApproved(tripId),
      ]);
      if (this.tripId === tripId) {
        this.plan.set(plan);
        this.agendaRouteApproved.set(approved);
      }
    } catch {
      if (this.tripId === tripId) {
        this.plan.set(null);
        this.error.set(
          this.accounts?.has(tripId)
            ? ACCOUNT_TRIP_UNREADABLE
            : planErrorMessage(domainError('PLAN_UNAVAILABLE', 'Sin plan legible')),
        );
      }
    }
  }

  // ------------------------------------------------------------ países

  // ------------------------------------------------------------ paradas

  /**
   * Busca ciudades. `popular` responde al escribir, sin red; `world` va a Nominatim y solo se lanza al
   * pulsar «Buscar» (legacy l. 7470–7520). Si llega una búsqueda nueva, la anterior se descarta.
   */
  async searchPlace(query: string, scope: GeocoderScope): Promise<void> {
    const run = ++this.searchRun;
    if (!query.trim()) {
      this.search.set(NO_SEARCH);
      return;
    }
    if (scope === 'world') this.search.set({ scope, status: 'loading', results: [] });
    const result = await this.searchPlaces.execute(query, scope);
    if (run !== this.searchRun) return;
    if (result.ok) {
      this.search.set({ scope, status: 'done', results: result.value });
      return;
    }
    if (scope === 'world') {
      const local = await this.searchPlaces.execute(query, 'popular');
      if (run !== this.searchRun) return;
      this.search.set({
        scope: 'world',
        status: 'degraded',
        results: local.ok ? local.value : [],
      });
      return;
    }
    this.search.set({ scope, status: 'error', results: [] });
  }

  clearSearch(): void {
    this.searchRun++;
    this.search.set(NO_SEARCH);
  }

  /**
   * Añade la ciudad como parada al final de la ruta en edición, con el pincel actual.
   */
  addPlace(candidate: PlaceCandidate): Promise<void> {
    const shape = this.shapes.length ? locateCountry(this.shapes, candidate) : null;
    const country: CountryRef | null = shape
      ? { key: shape.key as CountryKey, nameEs: countryNameEs(shape.nameEn), nameEn: shape.nameEn }
      : null;
    const place: Place = {
      name: candidate.name,
      countryKey: country?.key ?? null,
      countryNameEs: candidate.countryNameEs || country?.nameEs || '',
      countryNameEn: country?.nameEn ?? candidate.countryNameEn,
      point: candidate.point,
    };
    this.clearSearch();
    return this.addExistingPlace(place);
  }

  /** Añade una ciudad ya resuelta (ej. chip rápido desde otra ruta) al final de la ruta en edición. */
  addExistingPlace(place: Place): Promise<void> {
    const paint = this.brush();
    return this.run(
      (tripId) =>
        this.addRouteStop.execute({
          tripId,
          place,
          paint,
          autoPaintCountry: null,
        }),
      (added) =>
        `${place.name} añadida${added.visit > 1 ? ' de nuevo' : ''} (Parada #${added.position})`,
    );
  }

  /**
   * «Limpiar todo el mapa» (M01) con el mapa ya vacío, sin países ni paradas en la ruta en edición:
   * no hay nada que confirmar ni que guardar, solo se avisa (legacy, l. 11721).
   */
  readonly mapIsClean = computed(() => this.stops().length === 0);

  /** Aviso de «Limpiar paradas» cuando no hay nada que limpiar. No escribe plan ni bitácora. */
  announceMapClean(): void {
    this.announcement.set('No hay paradas que limpiar');
  }

  /** «Limpiar todo el mapa» (M01): países y paradas de la ruta en edición. La confirma la pantalla. */
  async clearMap(): Promise<void> {
    const plan = this.plan();
    const firstAgendaStop = this.agendaStops()[0];
    const clearingAgenda = plan ? plan.editingRouteId === plan.agendaRouteId : true;
    await this.run(
      (tripId) => this.clearMapCommand.execute({ tripId }),
      () => 'Mapa y paradas de la ruta en edición restablecidos',
    );
    if (clearingAgenda && firstAgendaStop && this.tripId && !this.error()) {
      await this.preserveDestinationAsOrigin(this.tripId, firstAgendaStop.place);
    }
  }

  async removeStop(stop: Stop): Promise<void> {
    if (this.removingStops().has(stop.id)) return;
    const firstAgendaStop = this.agendaStops()[0];
    const isRemovingDestination = firstAgendaStop?.id === stop.id;
    this.removingStops.update((current) => new Set([...current, stop.id]));
    try {
      await this.run(
        (tripId) => this.removeRouteStop.execute({ tripId, stopId: stop.id }),
        () => `${stop.place.name} eliminada`,
      );
      if (isRemovingDestination && this.tripId && !this.error()) {
        await this.preserveDestinationAsOrigin(this.tripId, stop.place);
      }
    } finally {
      this.removingStops.update((current) => {
        const next = new Set(current);
        next.delete(stop.id);
        return next;
      });
    }
  }

  /** Sube (−1) o baja (+1) una parada (legacy `moveCityOrder`). */
  async moveStop(stop: Stop, direction: -1 | 1): Promise<void> {
    const index = this.stops().findIndex((s) => s.id === stop.id);
    const toIndex = index + direction;
    if (index < 0 || toIndex < 0 || toIndex >= this.stops().length) return;
    const plan = this.plan();
    const firstAgendaStop = this.agendaStops()[0];
    const editingAgenda = plan ? plan.editingRouteId === plan.agendaRouteId : true;
    const changesDestination =
      editingAgenda && firstAgendaStop != null && (index === 0 || toIndex === 0);
    await this.run(
      (tripId) => this.moveRouteStop.execute({ tripId, stopId: stop.id, toIndex }),
      () => `${stop.place.name} ahora es la parada #${toIndex + 1}`,
    );
    if (changesDestination && this.tripId && !this.error()) {
      await this.preserveDestinationAsOrigin(this.tripId, firstAgendaStop.place);
    }
  }

  setNights(stop: Stop, nights: number): Promise<void> {
    return this.run(
      (tripId) => this.setStopNights.execute({ tripId, stopId: stop.id, nights }),
      () => `${stop.place.name}: ${nights} ${nights === 1 ? 'noche' : 'noches'}`,
    );
  }

  /** Transporte del tramo que llega a la parada (RN-27): reconecta el tramo (RN-37). */
  setTransport(stop: Stop, mode: TransportMode): Promise<void> {
    if (mode === stop.transportFromPrev && stop.connectedFromPrev) return Promise.resolve();
    return this.run(
      (tripId) => this.setStopTransport.execute({ tripId, stopId: stop.id, mode }),
      () => `Tramo a ${stop.place.name}: ${TRANSPORT_LABELS[mode]}`,
    );
  }

  /** Corta o reconecta el tramo que llega a la parada (RN-29). */
  setConnection(stop: Stop, connected: boolean): Promise<void> {
    return this.run(
      (tripId) => this.setLegConnection.execute({ tripId, stopId: stop.id, connected }),
      () =>
        connected
          ? `Tramo a ${stop.place.name} reconectado`
          : `Tramo a ${stop.place.name} cortado: no suma km ni transporte`,
    );
  }

  /** Vuelve a añadir la ciudad al final de la ruta (legacy «Repetir», RN-26). */
  repeatStop(stop: Stop): Promise<void> {
    const paint = this.brush();
    return this.run(
      (tripId) =>
        this.addRouteStop.execute({ tripId, place: stop.place, paint, autoPaintCountry: null }),
      (added) => `${stop.place.name} añadida de nuevo (Parada #${added.position})`,
    );
  }

  // ------------------------------------------------------------ orígenes

  private async addOrigin(candidate: PlaceCandidate): Promise<void> {
    this.clearSearch();
    await this.runOrigins(
      (tripId) =>
        this.tripOrigins.add(tripId, {
          name: candidate.name,
          countryName: candidate.countryNameEs,
          point: candidate.point,
        }),
      () => `${candidate.name} añadido como origen. Asigna quién vive allí.`,
    );
  }

  /** Guarda la ventana M08 de un origen o del destino: preferencias y quién vive ahí. */
  saveOrigin(
    residence: OriginId | 'destination',
    preferences: OriginPreferencesView | null,
    residents: readonly MemberId[],
    label: string,
  ): Promise<string | null> {
    return this.runOrigins(
      (tripId) => this.tripOrigins.update(tripId, residence, preferences, residents),
      () => `Origen ${label} guardado`,
    );
  }

  /** Quita un origen (RN-16); la confirmación la pide la pantalla. */
  removeOrigin(origin: OriginView): Promise<string | null> {
    return this.runOrigins(
      (tripId) => this.tripOrigins.remove(tripId, origin.id),
      () => `Origen ${origin.name} quitado`,
    );
  }

  /** Convierte una parada en origen (legacy `convertStopToOrigin`); la confirmación es de la pantalla. */
  convertStop(stop: Stop): Promise<void> {
    const next = this.queue.then(async () => {
      const tripId = this.tripId;
      if (!tripId) return;
      const result = await this.convertStopToOrigin.execute({ tripId, stopId: stop.id });
      if (this.tripId !== tripId) return;
      if (!result.ok) {
        this.error.set(planErrorMessage(result.error));
        return;
      }
      this.error.set(null);
      this.plan.set(result.value.plan);
      this.origins.set(result.value.origins);
      this.announcement.set(`${stop.place.name} ahora es un origen`);
    });
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** Como `run`, para los cambios de orígenes: aplica los orígenes nuevos o devuelve el error. */
  /**
   * Si había integrantes viviendo en el destino y se elimina esa 1.ª parada, conserva la ciudad como
   * origen real para que ninguno quede sin origen.
   */
  private async preserveDestinationAsOrigin(tripId: TripId, place: Place): Promise<void> {
    const snapshot = this.origins();
    if (!snapshot) return;
    const destResidents = snapshot.members.filter((m) => m.livesIn === 'destination');
    if (destResidents.length === 0) return;

    const key = normalizeForComparison(place.name);
    let target = snapshot.origins.find((o) => normalizeForComparison(o.name) === key) ?? null;
    if (!target) {
      const added = await this.tripOrigins.add(tripId, {
        name: place.name,
        countryName: place.countryNameEs,
        point: place.point,
      });
      if (!added.ok) return;
      target =
        added.value.origins.find((o) => normalizeForComparison(o.name) === key) ??
        added.value.origins.at(-1) ??
        null;
      if (!target) return;
    }

    const existingResidentIds = snapshot.members
      .filter((m) => m.livesIn === target.id)
      .map((m) => m.id);
    const mergedIds = Array.from(
      new Set([...existingResidentIds, ...destResidents.map((m) => m.id)]),
    );
    const updated = await this.tripOrigins.update(tripId, target.id, null, mergedIds);
    if (updated.ok && this.tripId === tripId) {
      this.origins.set(updated.value);
    }
  }

  private runOrigins(
    command: (tripId: TripId) => Promise<Result<TripOriginsSnapshot, DomainError>>,
    announce: () => string,
  ): Promise<string | null> {
    const next = this.queue.then(async () => {
      const tripId = this.tripId;
      if (!tripId) return null;
      const result = await command(tripId);
      if (this.tripId !== tripId) return null;
      if (!result.ok) {
        const message = planErrorMessage(result.error);
        this.error.set(message);
        return message;
      }
      this.error.set(null);
      this.origins.set(result.value);
      this.announcement.set(announce());
      return null;
    });
    this.queue = next.catch(() => undefined);
    return next as Promise<string | null>;
  }

  // ------------------------------------------------------------ rutas

  /** Ruta vacía o copia de la ruta en edición (legacy `createTripRoute`). Pasa a editarse. */
  createRoute(mode: 'empty' | 'copy'): Promise<void> {
    const source = this.editingRouteCard()?.name ?? 'Ruta 1';
    return this.run(
      (tripId) => this.createRouteCommand.execute({ tripId, mode }),
      () => {
        const name = this.editingRouteCard()?.name ?? '';
        return mode === 'copy'
          ? `Creada «${name}» a partir de «${source}»`
          : `Creada «${name}»: añade paradas con el buscador`;
      },
    );
  }

  selectRoute(routeId: RouteId): Promise<void> {
    if (this.editingRouteCard()?.id === routeId) return Promise.resolve();
    return this.run(
      (tripId) => this.selectEditingRoute.execute({ tripId, routeId }),
      () => `Editando «${this.editingRouteCard()?.name ?? ''}»`,
    );
  }

  /** Renombra la ruta en edición (RN-23). Un nombre vacío no se guarda y la UI vuelve al anterior. */
  renameRoute(name: string): Promise<void> {
    const route = this.editingRouteCard();
    if (!route || name.trim() === route.name) return Promise.resolve();
    return this.run(
      (tripId) => this.renameRouteCommand.execute({ tripId, routeId: route.id, name }),
      () => `Ruta renombrada: «${this.editingRouteCard()?.name ?? ''}»`,
    );
  }

  /**
   * ¿Hay trabajo ligado a la ruta de agenda (puerta aprobada, reservas o agenda)? La pantalla lo usa
   * para confirmar antes de cambiarla o borrarla (D-43, D-21). Si no se puede leer, `true`.
   */
  async agendaHasWork(): Promise<boolean> {
    const tripId = this.tripId;
    return tripId ? this.agendaRouteWork.execute(tripId) : false;
  }

  /** La ruta en edición pasa a ser la de Reservas, Agenda y Balance (RN-24). */
  useForAgenda(): Promise<void> {
    const route = this.editingRouteCard();
    if (!route || route.agenda) return Promise.resolve();
    return this.run(
      (tripId) => this.setAgendaRoute.execute({ tripId, routeId: route.id }),
      () => `«${route.name}» es ahora la ruta de Reservas, Agenda y Balance`,
    );
  }

  /** Elimina la ruta en edición (RN-25). La confirmación la pide la pantalla (D-21). */
  deleteEditingRoute(): Promise<void> {
    const route = this.editingRouteCard();
    if (!route) return Promise.resolve();
    return this.run(
      (tripId) => this.deleteRouteCommand.execute({ tripId, routeId: route.id }),
      () => `«${route.name}» eliminada`,
    );
  }

  /**
   * Cambia cómo se dibujan las líneas (TV1-028, «Ajustar línea» y «Ver ruta»). Con `commit = false`
   * solo se previsualiza (arrastrar un deslizador); al soltarlo, se guarda en el plan.
   */
  updateRouteStyle(patch: Partial<RouteStyle>, commit = true): Promise<void> {
    const style = { ...this.routeStyle(), ...patch };
    this.styleDraft.set(style);
    if (!commit) return Promise.resolve();
    return this.run(
      (tripId) => this.updateRouteStyleCommand.execute({ tripId, style }),
      () => '',
    ).finally(() => this.styleDraft.set(null));
  }

  // ------------------------------------------------------------ común

  /**
   * Lanza el comando de inmediato para que quede registrado al instante en la cola por viaje de
   * `PlanEditor` antes de cualquier navegación de pestaña, aplica el plan resultante en orden de
   * versión y anuncia el cambio (o muestra el error).
   */
  private async run<T>(
    command: (tripId: TripId) => Promise<Result<PlanChange<T>, DomainError>>,
    announce: (value: T) => string,
  ): Promise<void> {
    const tripId = this.tripId;
    if (!tripId) return;
    this.pendingWrites.update((n) => n + 1);
    try {
      const result = await command(tripId);
      if (this.tripId !== tripId) return;
      if (!result.ok) {
        this.error.set(planErrorMessage(result.error));
        return;
      }
      this.error.set(null);
      if (result.value.plan.meta.version >= (this.plan()?.meta.version ?? 0)) {
        this.plan.set(result.value.plan);
      }
      const message = announce(result.value.value);
      if (message) this.announcement.set(message);
    } finally {
      this.pendingWrites.update((n) => Math.max(0, n - 1));
    }
  }

  private loadCountries(): Promise<void> {
    // Se anula fuera de `fetchCountries`: si el cargador fallara de forma síncrona, el `catch`
    // correría antes de asignar `atlas` y quedaría guardada la promesa fallida, sin reintento.
    this.atlas ??= this.fetchCountries().then((loaded) => {
      if (!loaded) this.atlas = null;
    });
    return this.atlas;
  }

  /** `false` si el atlas no se pudo leer. */
  private async fetchCountries(): Promise<boolean> {
    try {
      const shapes = await this.loadAtlas();
      this.shapes = shapes;
      this.countries.set(
        shapes
          .map(({ key, nameEn }) => {
            const nameEs = countryNameEs(nameEn);
            return { key, nameEn, nameEs, search: normalizeForComparison(`${nameEs} ${nameEn}`) };
          })
          .sort((a, b) => a.nameEs.localeCompare(b.nameEs, 'es')),
      );
      return true;
    } catch {
      // El mapa ya avisa y ofrece reintentar; la lista se queda vacía y el próximo `open()` reintenta.
      return false;
    }
  }
}

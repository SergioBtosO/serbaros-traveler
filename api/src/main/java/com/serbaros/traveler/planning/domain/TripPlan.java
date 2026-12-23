package com.serbaros.traveler.planning.domain;

import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.GeoPoint;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.TransportMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.function.UnaryOperator;
import java.util.stream.IntStream;

/**
 * Las rutas del viaje, los países pintados y los ajustes del presupuesto. Siempre hay entre 1 y 3 rutas, la
 * de agenda es una de ellas y ninguna parada se repite, ni en rutas distintas (C7). Es inmutable: cada
 * orden devuelve otro, igual al anterior si no cambia nada.
 *
 * <p>La ruta en edición no está: es de cada persona.
 */
public record TripPlan(UUID tripId, int version, UUID agendaRouteId, List<Route> routes,
    List<PaintedCountry> paintedCountries, BudgetSettings budget, RouteStyle routeStyle) {

  public enum CountryOutcome {
    PAINTED, RECOLORED, UNPAINTED;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  public record ToggledCountry(TripPlan plan, CountryOutcome outcome) {}

  private static final int MAX_ROUTES = 3;
  private static final int MAX_STOPS = 100;
  private static final int MAX_COUNTRIES = 300;

  public TripPlan {
    routes = List.copyOf(routes);
    paintedCountries = List.copyOf(paintedCountries);
  }

  /** Con una ruta vacía, que es la de agenda. */
  public static TripPlan create(UUID tripId, UUID firstRouteId, Currency currency, Instant now) {
    return new TripPlan(tripId, 1, firstRouteId, List.of(new Route(firstRouteId, "Ruta 1", now, List.of())),
        List.of(), new BudgetSettings(BudgetSettings.Tier.MID, currency), RouteStyle.DEFAULT);
  }

  public Optional<Route> route(UUID routeId) {
    return routes.stream().filter(route -> route.id().equals(routeId)).findFirst();
  }

  public Optional<Stop> stop(UUID stopId) {
    return routes.stream().flatMap(route -> route.stops().stream())
        .filter(stop -> stop.id().equals(stopId)).findFirst();
  }

  /** @param name {@code null}: el primer «Ruta N» libre */
  public TripPlan addRoute(UUID routeId, String name, Instant now) {
    return add(new Route(routeId, name == null ? nextRouteName() : name, now, List.of()));
  }

  /** Cada parada copiada recibe un id nuevo. @param name {@code null}: «… (copia)» */
  public TripPlan copyRoute(UUID sourceId, UUID routeId, String name, Instant now, Supplier<UUID> ids) {
    Route source = route(sourceId).orElseThrow(() -> new ProblemException(ProblemCode.REFERENCE_INVALID));
    return add(new Route(routeId, name == null ? source.nameForCopy() : name, now,
        source.stops().stream().map(stop -> stop.withId(ids.get())).toList()));
  }

  public TripPlan renameRoute(UUID routeId, String name) {
    Route route = find(routeId);
    return replace(new Route(routeId, name, route.createdAt(), route.stops()));
  }

  public TripPlan setAgendaRoute(UUID routeId) {
    if (route(routeId).isEmpty()) {
      throw new ProblemException(ProblemCode.REFERENCE_INVALID);
    }
    return new TripPlan(tripId, version, routeId, routes, paintedCountries, budget, routeStyle);
  }

  /** Nunca la única. Si era la de agenda, pasa a serlo la primera que quede (RN-25). */
  public TripPlan deleteRoute(UUID routeId) {
    find(routeId);
    if (routes.size() == 1) {
      throw new ProblemException(ProblemCode.ROUTE_LAST_CANNOT_BE_DELETED);
    }
    var remaining = routes.stream().filter(route -> !route.id().equals(routeId)).toList();
    return new TripPlan(tripId, version, routeId.equals(agendaRouteId) ? remaining.getFirst().id() : agendaRouteId,
        remaining, paintedCountries, budget, routeStyle);
  }

  /** Al final de la ruta. @param transport {@code null}: el que sugiere la distancia */
  public TripPlan addStop(UUID routeId, UUID stopId, Place place, int nights, TransportMode transport,
      PaintStyle paint) {
    Route route = find(routeId);
    if (route.stops().size() >= MAX_STOPS) {
      throw new ProblemException(ProblemCode.COLLECTION_LIMIT_REACHED);
    }
    GeoPoint previous = route.stops().isEmpty() ? null : route.stops().getLast().place().point();
    var stops = new ArrayList<>(route.stops());
    stops.add(new Stop(stopId, place, nights,
        transport == null ? Stop.suggestedTransport(previous, place.point()) : transport, true, CustomRates.NONE,
        paint));
    return replace(route.with(stops));
  }

  public TripPlan removeStop(UUID routeId, UUID stopId) {
    Route route = find(routeId);
    int index = indexOf(route, stopId);
    var stops = new ArrayList<>(route.stops());
    stops.remove(index);
    return replace(route.with(stops));
  }

  public TripPlan moveStop(UUID routeId, UUID stopId, int position) {
    Route route = find(routeId);
    int index = indexOf(route, stopId);
    if (position >= route.stops().size()) {
      throw new ProblemException(ProblemCode.STOP_INDEX_OUT_OF_RANGE);
    }
    var stops = new ArrayList<>(route.stops());
    stops.add(position, stops.remove(index));
    return replace(route.with(stops));
  }

  public TripPlan setNights(UUID routeId, UUID stopId, int nights) {
    return change(routeId, stopId, stop -> stop.withNights(nights));
  }

  public TripPlan setTransport(UUID routeId, UUID stopId, TransportMode mode) {
    return change(routeId, stopId, stop -> stop.withTransport(mode));
  }

  /** La primera parada no tiene trayecto de llegada (RN-29). */
  public TripPlan connectLeg(UUID routeId, UUID stopId, boolean connected) {
    if (indexOf(find(routeId), stopId) == 0) {
      throw new ProblemException(ProblemCode.STOP_HAS_NO_LEG);
    }
    return change(routeId, stopId, stop -> stop.connected(connected));
  }

  /** @param rate {@code null} quita la tarifa */
  public TripPlan setRate(UUID routeId, UUID stopId, CustomRates.Kind kind, Money rate) {
    return change(routeId, stopId, stop -> stop.withRates(stop.customRates().with(kind, rate)));
  }

  public TripPlan resetRates(UUID routeId) {
    Route route = find(routeId);
    return replace(route.with(route.stops().stream().map(stop -> stop.withRates(CustomRates.NONE)).toList()));
  }

  /** Marcar pone la tarifa de alojamiento a 0; desmarcar la quita. Las que ya están así no cambian. */
  public TripPlan setFreeStays(UUID routeId, Collection<UUID> stopIds, boolean free) {
    Route route = find(routeId);
    if (!route.stops().stream().map(Stop::id).toList().containsAll(stopIds)) {
      throw new ProblemException(ProblemCode.REFERENCE_INVALID);
    }
    Money lodging = free ? new Money(0, budget.displayCurrency()) : null;
    return replace(route.with(route.stops().stream()
        .map(stop -> !stopIds.contains(stop.id()) || stop.freeStay() == free ? stop
            : stop.withRates(stop.customRates().with(CustomRates.Kind.LODGING, lodging))).toList()));
  }

  /** Lo pinta; con el mismo color, lo desmarca; con otro, lo recolorea (RN-31). */
  public ToggledCountry toggle(PaintedCountry country) {
    var countries = new ArrayList<>(paintedCountries);
    for (int index = 0; index < countries.size(); index++) {
      if (countries.get(index).countryKey().equals(country.countryKey())) {
        if (countries.get(index).paint().color().equalsIgnoreCase(country.paint().color())) {
          countries.remove(index);
          return new ToggledCountry(withCountries(countries), CountryOutcome.UNPAINTED);
        }
        countries.set(index, country);
        return new ToggledCountry(withCountries(countries), CountryOutcome.RECOLORED);
      }
    }
    return new ToggledCountry(paint(country), CountryOutcome.PAINTED);
  }

  /** Pinta un país, salvo que ya lo esté (RN-30). */
  public TripPlan paint(PaintedCountry country) {
    if (paintedCountries.stream().anyMatch(painted -> painted.countryKey().equals(country.countryKey()))) {
      return this;
    }
    if (paintedCountries.size() >= MAX_COUNTRIES) {
      throw new ProblemException(ProblemCode.COLLECTION_LIMIT_REACHED);
    }
    var countries = new ArrayList<>(paintedCountries);
    countries.add(country);
    return withCountries(countries);
  }

  /** Quita todos los países y las paradas de esa ruta. */
  public TripPlan clearMap(UUID routeId) {
    return replace(find(routeId).with(List.of())).withCountries(List.of());
  }

  public TripPlan with(BudgetSettings settings) {
    return new TripPlan(tripId, version, agendaRouteId, routes, paintedCountries, settings, routeStyle);
  }

  public TripPlan with(RouteStyle style) {
    return new TripPlan(tripId, version, agendaRouteId, routes, paintedCountries, budget, style);
  }

  private String nextRouteName() {
    var used = routes.stream().map(Route::name).toList();
    return IntStream.rangeClosed(1, MAX_ROUTES + 1).mapToObj(number -> "Ruta " + number)
        .filter(name -> !used.contains(name)).findFirst().orElseThrow();
  }

  private TripPlan add(Route route) {
    if (routes.size() >= MAX_ROUTES) {
      throw new ProblemException(ProblemCode.ROUTE_LIMIT_REACHED);
    }
    var all = new ArrayList<>(routes);
    all.add(route);
    return withRoutes(all);
  }

  private Route find(UUID routeId) {
    return route(routeId).orElseThrow(() -> new ProblemException(ProblemCode.RESOURCE_NOT_FOUND));
  }

  private static int indexOf(Route route, UUID stopId) {
    return IntStream.range(0, route.stops().size())
        .filter(index -> route.stops().get(index).id().equals(stopId)).findFirst()
        .orElseThrow(() -> new ProblemException(ProblemCode.RESOURCE_NOT_FOUND));
  }

  private TripPlan change(UUID routeId, UUID stopId, UnaryOperator<Stop> work) {
    Route route = find(routeId);
    var stops = new ArrayList<>(route.stops());
    int index = indexOf(route, stopId);
    stops.set(index, work.apply(stops.get(index)));
    return replace(route.with(stops));
  }

  private TripPlan replace(Route changed) {
    return withRoutes(routes.stream().map(route -> route.id().equals(changed.id()) ? changed : route).toList());
  }

  private TripPlan withRoutes(List<Route> changed) {
    return new TripPlan(tripId, version, agendaRouteId, changed, paintedCountries, budget, routeStyle);
  }

  private TripPlan withCountries(List<PaintedCountry> countries) {
    return new TripPlan(tripId, version, agendaRouteId, routes, countries, budget, routeStyle);
  }
}

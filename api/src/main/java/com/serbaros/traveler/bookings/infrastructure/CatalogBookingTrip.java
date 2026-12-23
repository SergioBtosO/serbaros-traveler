package com.serbaros.traveler.bookings.infrastructure;

import com.serbaros.traveler.bookings.application.port.BookingTrip;
import com.serbaros.traveler.bookings.domain.People;
import com.serbaros.traveler.bookings.domain.RouteSync;
import com.serbaros.traveler.planning.application.AgendaRoutes;
import com.serbaros.traveler.planning.application.PlanCatalog;
import com.serbaros.traveler.trips.application.TripRoster;
import java.util.Set;
import java.util.UUID;

public class CatalogBookingTrip implements BookingTrip {

  private final TripRoster trips;
  private final AgendaRoutes routes;
  private final PlanCatalog plans;

  public CatalogBookingTrip(TripRoster trips, AgendaRoutes routes, PlanCatalog plans) {
    this.trips = trips;
    this.routes = routes;
    this.plans = plans;
  }

  @Override
  public People people(UUID tripId) {
    var roster = trips.of(tripId);
    return new People(roster.people().stream().map(person -> new People.Person(person.id(), person.active(),
        person.confirmed(), person.joinStopId(), person.leaveStopId())).toList(), roster.membersMin(),
        routes.agendaRoute(tripId).stops().stream().map(AgendaRoutes.Leg::stopId).toList());
  }

  @Override
  public boolean hasDates(UUID tripId) {
    return trips.of(tripId).hasDates();
  }

  @Override
  public RouteSync.Route agendaRoute(UUID tripId) {
    var route = routes.agendaRoute(tripId);
    return new RouteSync.Route(route.routeId(), route.stops().stream().map(stop -> new RouteSync.Stop(stop.stopId(),
        stop.name(), stop.nights(), stop.transport(), stop.lodging(), stop.leg())).toList());
  }

  @Override
  public boolean hasStop(UUID tripId, UUID stopId) {
    return plans.haveStops(tripId, Set.of(stopId));
  }
}

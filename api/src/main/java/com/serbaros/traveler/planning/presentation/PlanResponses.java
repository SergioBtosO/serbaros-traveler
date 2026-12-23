package com.serbaros.traveler.planning.presentation;

import com.serbaros.traveler.planning.application.TripPlans;
import com.serbaros.traveler.planning.domain.BudgetSettings;
import com.serbaros.traveler.planning.domain.CustomRates;
import com.serbaros.traveler.planning.domain.GateVersion;
import com.serbaros.traveler.planning.domain.PaintStyle;
import com.serbaros.traveler.planning.domain.PaintedCountry;
import com.serbaros.traveler.planning.domain.Place;
import com.serbaros.traveler.planning.domain.Route;
import com.serbaros.traveler.planning.domain.RouteStyle;
import com.serbaros.traveler.planning.domain.TripPlan;
import com.serbaros.traveler.shared.domain.TransportMode;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Respuestas del plan. Lo que coincide con el contrato sale tal cual del dominio. */
final class PlanResponses {

  private PlanResponses() {}

  record StopResponse(UUID id, Place place, int nights, TransportMode transportFromPrev,
      boolean connectedFromPrev, CustomRates customRates, PaintStyle paint, boolean isFreeStay) {}

  record RouteResponse(UUID id, String name, Instant createdAt, List<StopResponse> stops) {}

  record TripPlanResponse(UUID tripId, int version, UUID agendaRouteId, List<RouteResponse> routes,
      List<PaintedCountry> paintedCountries, BudgetSettings budget, RouteStyle routeStyle) {}

  record MyTripState(UUID editingRouteId, String source) {}

  record AgendaRouteResult(TripPlanResponse plan, GateVersion bookingGate) {}

  record DeletedRouteResult(TripPlanResponse plan, boolean agendaRouteChanged, GateVersion bookingGate) {}

  record ToggledCountry(TripPlanResponse plan, TripPlan.CountryOutcome outcome) {}

  static TripPlanResponse body(TripPlan plan) {
    return new TripPlanResponse(plan.tripId(), plan.version(), plan.agendaRouteId(),
        plan.routes().stream().map(PlanResponses::body).toList(), plan.paintedCountries(), plan.budget(),
        plan.routeStyle());
  }

  static MyTripState body(TripPlans.EditingRoute route) {
    return new MyTripState(route.routeId(), route.selected() ? "selected" : "agenda-fallback");
  }

  private static RouteResponse body(Route route) {
    return new RouteResponse(route.id(), route.name(), route.createdAt(), route.stops().stream()
        .map(stop -> new StopResponse(stop.id(), stop.place(), stop.nights(), stop.transportFromPrev(),
            stop.connectedFromPrev(), stop.customRates(), stop.paint(), stop.freeStay())).toList());
  }
}

package com.serbaros.traveler.planning.application;

import static com.serbaros.traveler.shared.domain.ActivityNote.Category.BUDGET;
import static com.serbaros.traveler.shared.domain.ActivityNote.Category.ROUTE;

import com.serbaros.traveler.planning.domain.CustomRates;
import com.serbaros.traveler.planning.domain.Stop;
import com.serbaros.traveler.planning.domain.TripPlan;
import com.serbaros.traveler.shared.domain.ActivityNote;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.TransportMode;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

/** Textos de la bitácora: los de la app. Solo llevan nombres de lugares y rutas. */
final class PlanNotes {

  private PlanNotes() {}

  static ActivityNote stopAdded(TripPlan plan, UUID routeId) {
    var stops = plan.route(routeId).orElseThrow().stops();
    Stop added = stops.getLast();
    return route("Se añadió parada #" + stops.size() + ": " + added.place().name() + " (" + added.nights()
        + " noches)");
  }

  static ActivityNote stopRemoved(TripPlan before, UUID stopId) {
    return route("Se eliminó la parada: " + stop(before, stopId));
  }

  static ActivityNote transportChanged(TripPlan plan, UUID stopId, TransportMode mode) {
    return route("Transporte hacia " + stop(plan, stopId) + " cambiado a " + switch (mode) {
      case PLANE -> "Avión";
      case TRAIN -> "Tren";
      case BUS -> "Bus";
      case CAR -> "Automóvil";
      case MOTO -> "Moto";
      case WALK -> "Caminando";
      case SHIP -> "Barco";
    });
  }

  static ActivityNote nightsChanged(TripPlan plan, UUID stopId, int nights) {
    return budget("Noches en " + stop(plan, stopId) + " ajustadas a " + nights);
  }

  static ActivityNote rateChanged(TripPlan plan, UUID stopId, CustomRates.Kind kind, Money rate) {
    String name = stop(plan, stopId);
    if (rate == null) {
      return budget("Tarifa orientativa de nuevo en " + name);
    }
    return budget(switch (kind) {
      case LODGING -> "Hospedaje en " + name + " ajustado a " + rate.display() + "/noche";
      case FOOD -> "Comida en " + name + " ajustada a " + rate.display() + "/día";
      case LEG -> "Costo de transporte hacia " + name + " ajustado a " + rate.display();
    });
  }

  static ActivityNote freeStays(TripPlan plan, List<UUID> stopIds, boolean free) {
    return budget((free ? "Hospedaje gratuito en " : "Tarifa orientativa de hospedaje de nuevo en ")
        + stopIds.stream().map(id -> stop(plan, id)).collect(Collectors.joining(", ")));
  }

  static ActivityNote ratesReset() {
    return budget("Tarifas automáticas del presupuesto restablecidas");
  }

  static ActivityNote routeCreated(TripPlan plan, UUID routeId, boolean copy) {
    return route((copy ? "Ruta duplicada: " : "Nueva ruta vacía: ") + name(plan, routeId));
  }

  static ActivityNote routeRenamed(TripPlan before, TripPlan after, UUID routeId) {
    return route("Ruta renombrada: " + name(before, routeId) + " → " + name(after, routeId));
  }

  static ActivityNote routeDeleted(TripPlan before, UUID routeId) {
    return route("Ruta eliminada: " + name(before, routeId));
  }

  static ActivityNote agendaRouteChosen(TripPlan plan) {
    return route("Ruta elegida para la agenda: " + name(plan, plan.agendaRouteId()));
  }

  static ActivityNote mapCleared() {
    return route("Mapa y paradas de la ruta en edición restablecidos");
  }

  private static String stop(TripPlan plan, UUID stopId) {
    return plan.stop(stopId).orElseThrow().place().name();
  }

  private static String name(TripPlan plan, UUID routeId) {
    return plan.route(routeId).orElseThrow().name();
  }

  private static ActivityNote route(String text) {
    return new ActivityNote(ROUTE, text);
  }

  private static ActivityNote budget(String text) {
    return new ActivityNote(BUDGET, text);
  }
}

package com.serbaros.traveler.planning.infrastructure;

import com.serbaros.traveler.planning.application.AgendaRoutes;
import com.serbaros.traveler.planning.application.port.PlanStore;
import com.serbaros.traveler.planning.domain.CostEstimate;
import com.serbaros.traveler.planning.domain.Stop;
import com.serbaros.traveler.planning.domain.TripPlan;
import com.serbaros.traveler.shared.domain.Currency;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

public class EstimatedAgendaRoutes implements AgendaRoutes {

  private final PlanStore plans;

  public EstimatedAgendaRoutes(PlanStore plans) {
    this.plans = plans;
  }

  @Override
  public AgendaRoute agendaRoute(UUID tripId) {
    TripPlan plan = plans.find(tripId).orElseThrow();
    List<Stop> stops = plan.route(plan.agendaRouteId()).orElseThrow().stops();
    List<Leg> legs = new ArrayList<>();
    for (int index = 0; index < stops.size(); index++) {
      Stop stop = stops.get(index);
      Stop previous = index == 0 ? null : stops.get(index - 1);
      legs.add(new Leg(stop.id(), stop.place().name(), stop.nights(), stop.transportFromPrev(),
          CostEstimate.lodging(stop, plan.budget()), CostEstimate.leg(previous, stop, plan.budget())));
    }
    return new AgendaRoute(plan.agendaRouteId(), legs);
  }

  @Override
  public Currency displayCurrency(UUID tripId) {
    return plans.find(tripId).orElseThrow().budget().displayCurrency();
  }
}

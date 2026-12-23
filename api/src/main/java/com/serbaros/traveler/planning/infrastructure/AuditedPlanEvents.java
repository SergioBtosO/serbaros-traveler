package com.serbaros.traveler.planning.infrastructure;

import com.serbaros.traveler.audit.application.SecurityAudit;
import com.serbaros.traveler.planning.application.port.PlanEvents;
import java.util.UUID;

public class AuditedPlanEvents implements PlanEvents {

  private final SecurityAudit audit;

  public AuditedPlanEvents(SecurityAudit audit) {
    this.audit = audit;
  }

  @Override
  public void agendaRouteChanged(UUID actor, UUID tripId, UUID routeId) {
    audit.record(new SecurityAudit.Event("agenda_route_changed", "success", actor, tripId, routeId));
  }
}

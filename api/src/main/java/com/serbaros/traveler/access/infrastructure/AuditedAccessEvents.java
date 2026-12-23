package com.serbaros.traveler.access.infrastructure;

import com.serbaros.traveler.access.application.port.AccessEvents;
import com.serbaros.traveler.audit.application.SecurityAudit;
import java.util.Locale;
import java.util.UUID;

public class AuditedAccessEvents implements AccessEvents {

  private final SecurityAudit audit;

  public AuditedAccessEvents(SecurityAudit audit) {
    this.audit = audit;
  }

  @Override
  public void record(Event event, UUID actor, UUID tripId, UUID target) {
    audit.record(new SecurityAudit.Event(
        event.name().toLowerCase(Locale.ROOT), "success", actor, tripId, target));
  }
}

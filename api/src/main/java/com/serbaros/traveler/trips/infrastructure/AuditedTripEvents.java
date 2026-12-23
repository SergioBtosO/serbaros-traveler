package com.serbaros.traveler.trips.infrastructure;

import com.serbaros.traveler.audit.application.SecurityAudit;
import com.serbaros.traveler.trips.application.port.TripEvents;
import java.util.Locale;
import java.util.UUID;

public class AuditedTripEvents implements TripEvents {

  private final SecurityAudit audit;

  public AuditedTripEvents(SecurityAudit audit) {
    this.audit = audit;
  }

  @Override
  public void record(Event event, UUID actor, UUID tripId, UUID memberId) {
    audit.record(new SecurityAudit.Event(
        event.name().toLowerCase(Locale.ROOT), "success", actor, tripId, memberId));
  }
}

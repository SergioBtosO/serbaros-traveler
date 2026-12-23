package com.serbaros.traveler.finance.infrastructure;

import com.serbaros.traveler.audit.application.SecurityAudit;
import com.serbaros.traveler.finance.application.port.FinanceEvents;
import java.util.Locale;
import java.util.UUID;

public class AuditedFinanceEvents implements FinanceEvents {

  private final SecurityAudit audit;

  public AuditedFinanceEvents(SecurityAudit audit) {
    this.audit = audit;
  }

  @Override
  public void record(Event event, UUID actor, UUID tripId, UUID targetId) {
    audit.record(new SecurityAudit.Event(
        event.name().toLowerCase(Locale.ROOT), "success", actor, tripId, targetId));
  }
}

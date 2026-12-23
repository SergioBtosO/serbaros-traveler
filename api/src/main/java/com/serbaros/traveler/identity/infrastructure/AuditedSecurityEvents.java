package com.serbaros.traveler.identity.infrastructure;

import com.serbaros.traveler.audit.application.SecurityAudit;
import com.serbaros.traveler.identity.application.port.SecurityEvents;
import java.util.UUID;

public class AuditedSecurityEvents implements SecurityEvents {

  private final SecurityAudit audit;

  public AuditedSecurityEvents(SecurityAudit audit) {
    this.audit = audit;
  }

  @Override
  public void accountCreated(UUID userId) {
    record("account_created", userId, userId);
  }

  @Override
  public void allSessionsClosed(UUID userId) {
    record("all_sessions_closed", userId, userId);
  }

  @Override
  public void sessionsClosedByProvider(UUID userId) {
    record("sessions_closed_by_provider", null, userId);
  }

  private void record(String action, UUID actor, UUID target) {
    audit.record(new SecurityAudit.Event(action, "success", actor, null, target));
  }
}

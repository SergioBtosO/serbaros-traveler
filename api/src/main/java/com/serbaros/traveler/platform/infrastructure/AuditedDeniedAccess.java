package com.serbaros.traveler.platform.infrastructure;

import com.serbaros.traveler.audit.application.SecurityAudit;
import com.serbaros.traveler.platform.application.DeniedAccess;
import com.serbaros.traveler.shared.domain.PermissionDeniedException;

/** La acción es la capacidad que faltaba: {@code membership.manage} se guarda como {@code membership_manage}. */
public class AuditedDeniedAccess implements DeniedAccess {

  private final SecurityAudit audit;

  public AuditedDeniedAccess(SecurityAudit audit) {
    this.audit = audit;
  }

  @Override
  public void record(PermissionDeniedException denied) {
    audit.record(new SecurityAudit.Event(denied.capability().id().replaceAll("[.-]", "_"), "denied",
        denied.userId(), denied.tripId(), null));
  }
}

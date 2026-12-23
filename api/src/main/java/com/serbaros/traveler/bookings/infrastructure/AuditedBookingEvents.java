package com.serbaros.traveler.bookings.infrastructure;

import com.serbaros.traveler.audit.application.SecurityAudit;
import com.serbaros.traveler.bookings.application.port.BookingEvents;
import java.util.UUID;

public class AuditedBookingEvents implements BookingEvents {

  private final SecurityAudit audit;

  public AuditedBookingEvents(SecurityAudit audit) {
    this.audit = audit;
  }

  @Override
  public void gateApproved(UUID actor, UUID tripId) {
    audit.record(new SecurityAudit.Event("booking_gate_approved", "success", actor, tripId, null));
  }

  @Override
  public void gateReopened(UUID actor, UUID tripId) {
    audit.record(new SecurityAudit.Event("booking_gate_reopened", "success", actor, tripId, null));
  }
}

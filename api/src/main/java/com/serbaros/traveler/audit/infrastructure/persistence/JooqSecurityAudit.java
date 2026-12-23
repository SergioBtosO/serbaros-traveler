package com.serbaros.traveler.audit.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.SecurityAuditEvent.SECURITY_AUDIT_EVENT;

import com.serbaros.traveler.audit.application.SecurityAudit;
import java.util.UUID;
import org.jooq.DSLContext;
import org.slf4j.MDC;

public class JooqSecurityAudit implements SecurityAudit {

  private final DSLContext database;

  public JooqSecurityAudit(DSLContext database) {
    this.database = database;
  }

  @Override
  public void record(Event event) {
    String correlationId = MDC.get("correlationId"); // Lo pone RequestTraceFilter.
    database.insertInto(SECURITY_AUDIT_EVENT)
        .set(SECURITY_AUDIT_EVENT.ACTION, event.action())
        .set(SECURITY_AUDIT_EVENT.OUTCOME, event.outcome())
        .set(SECURITY_AUDIT_EVENT.ACTOR_USER_ID, event.actorUserId())
        .set(SECURITY_AUDIT_EVENT.TRIP_ID, event.tripId())
        .set(SECURITY_AUDIT_EVENT.TARGET_ID, event.targetId())
        .set(SECURITY_AUDIT_EVENT.CORRELATION_ID, correlationId == null ? null : UUID.fromString(correlationId))
        .execute();
  }
}

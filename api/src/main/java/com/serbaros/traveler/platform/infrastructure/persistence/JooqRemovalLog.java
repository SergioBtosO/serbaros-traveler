package com.serbaros.traveler.platform.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.RemovalLog.REMOVAL_LOG;
import static java.time.ZoneOffset.UTC;

import com.serbaros.traveler.shared.application.port.RemovalLog;
import java.time.Instant;
import java.util.UUID;
import org.jooq.DSLContext;

/** Solo apunta. El envío fuera del VPS es otro proceso. */
public class JooqRemovalLog implements RemovalLog {

  private final DSLContext database;

  public JooqRemovalLog(DSLContext database) {
    this.database = database;
  }

  @Override
  public void membershipRemoved(UUID tripId, UUID userId, Instant now) {
    add("membership_removed", tripId, userId, null, null, now);
  }

  @Override
  public void roleLowered(UUID tripId, UUID userId, String resultingRole, Instant now) {
    add("role_lowered", tripId, userId, null, resultingRole, now);
  }

  @Override
  public void memberUnlinked(UUID tripId, UUID userId, UUID memberId, Instant now) {
    add("member_unlinked", tripId, userId, memberId, null, now);
  }

  @Override
  public void tripDeleted(UUID tripId, Instant now) {
    add("trip_deleted", tripId, null, null, null, now);
  }

  @Override
  public void personalDataDeleted(UUID tripId, UUID memberId, Instant now) {
    add("personal_data_deleted", tripId, null, memberId, null, now);
  }

  private void add(String kind, UUID tripId, UUID userId, UUID memberId, String resultingRole, Instant now) {
    database.insertInto(REMOVAL_LOG)
        .set(REMOVAL_LOG.KIND, kind)
        .set(REMOVAL_LOG.TRIP_ID, tripId)
        .set(REMOVAL_LOG.USER_ID, userId)
        .set(REMOVAL_LOG.MEMBER_ID, memberId)
        .set(REMOVAL_LOG.RESULTING_ROLE, resultingRole)
        .set(REMOVAL_LOG.OCCURRED_AT, now.atOffset(UTC))
        .execute();
  }
}

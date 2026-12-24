package com.serbaros.traveler.activity.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.ActivityLog.ACTIVITY_LOG;
import static java.time.ZoneOffset.UTC;
import static org.jooq.impl.DSL.noCondition;
import static org.jooq.impl.DSL.row;

import com.serbaros.traveler.activity.application.port.ActivityStore;
import com.serbaros.traveler.activity.domain.ActivityEntry;
import com.serbaros.traveler.shared.application.port.ActivityLog;
import com.serbaros.traveler.shared.domain.ActivityNote;
import com.serbaros.traveler.shared.domain.Codes;
import com.serbaros.traveler.shared.domain.Page;
import com.serbaros.travelerdb.tables.records.ActivityLogRecord;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jooq.DSLContext;

public class JooqActivity implements ActivityLog, ActivityStore {

  private static final int KEPT = 50;

  private final DSLContext database;

  public JooqActivity(DSLContext database) {
    this.database = database;
  }

  /** Recorta al escribir. No hay dos a la vez en el mismo viaje: quien anota lo tiene bloqueado. */
  @Override
  public void record(UUID tripId, UUID actorUserId, ActivityNote note, Instant now) {
    database.insertInto(ACTIVITY_LOG)
        .set(ACTIVITY_LOG.TRIP_ID, tripId)
        .set(ACTIVITY_LOG.ID, UUID.randomUUID())
        .set(ACTIVITY_LOG.AT, now.atOffset(UTC))
        .set(ACTIVITY_LOG.CATEGORY, note.category().toString())
        .set(ACTIVITY_LOG.TEXT, note.text())
        .set(ACTIVITY_LOG.ACTOR_USER_ID, actorUserId)
        .execute();
    database.deleteFrom(ACTIVITY_LOG)
        .where(ACTIVITY_LOG.TRIP_ID.eq(tripId), ACTIVITY_LOG.ID.in(database.select(ACTIVITY_LOG.ID)
            .from(ACTIVITY_LOG).where(ACTIVITY_LOG.TRIP_ID.eq(tripId))
            .orderBy(ACTIVITY_LOG.AT.desc(), ACTIVITY_LOG.ID.desc()).offset(KEPT)))
        .execute();
  }

  @Override
  public void addAll(UUID tripId, List<ActivityEntry> entries) {
    database.batchInsert(entries.stream().map(entry -> new ActivityLogRecord(tripId, entry.id(),
        entry.at().atOffset(UTC), entry.category().toString(), entry.text(), entry.actorUserId())).toList()).execute();
  }

  @Override
  public List<ActivityEntry> list(UUID tripId, Page.Position before, int max) {
    return database.selectFrom(ACTIVITY_LOG)
        .where(ACTIVITY_LOG.TRIP_ID.eq(tripId), before == null ? noCondition()
            : row(ACTIVITY_LOG.AT, ACTIVITY_LOG.ID).lt(before.createdAt().atOffset(UTC), before.id()))
        .orderBy(ACTIVITY_LOG.AT.desc(), ACTIVITY_LOG.ID.desc())
        .limit(max)
        .fetch(entry -> new ActivityEntry(entry.getId(), entry.getAt().toInstant(),
            Codes.of(ActivityNote.Category.class, entry.getCategory()), entry.getText(), entry.getActorUserId()));
  }

  @Override
  public void clear(UUID tripId) {
    database.deleteFrom(ACTIVITY_LOG).where(ACTIVITY_LOG.TRIP_ID.eq(tripId)).execute();
  }
}

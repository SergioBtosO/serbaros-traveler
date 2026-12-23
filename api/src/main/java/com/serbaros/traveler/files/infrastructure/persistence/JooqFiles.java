package com.serbaros.traveler.files.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.FileDeletion.FILE_DELETION;
import static com.serbaros.travelerdb.tables.FileObject.FILE_OBJECT;
import static java.time.ZoneOffset.UTC;
import static org.jooq.impl.DSL.row;
import static org.jooq.impl.DSL.val;

import com.serbaros.traveler.files.application.FileCatalog;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.jooq.DSLContext;

public class JooqFiles implements FileCatalog {

  private static final Duration GRACE = Duration.ofDays(7);

  private final DSLContext database;

  public JooqFiles(DSLContext database) {
    this.database = database;
  }

  @Override
  public Map<UUID, StoredFile> find(Map<UUID, UUID> fileByTrip) {
    return database.selectFrom(FILE_OBJECT)
        .where(row(FILE_OBJECT.TRIP_ID, FILE_OBJECT.ID).in(fileByTrip.entrySet().stream()
            .map(file -> row(file.getKey(), file.getValue())).toList()))
        .fetchMap(FILE_OBJECT.TRIP_ID, file ->
            new StoredFile(file.getId(), file.getMimeType(), file.getSizeBytes(), file.getStatus()));
  }

  @Override
  public void discardAll(UUID tripId, Instant now) {
    database.insertInto(FILE_DELETION, FILE_DELETION.OBJECT_KEY, FILE_DELETION.REQUESTED_AT, FILE_DELETION.DELETE_AFTER)
        .select(database.select(FILE_OBJECT.OBJECT_KEY, val(now.atOffset(UTC)), val(now.plus(GRACE).atOffset(UTC)))
            .from(FILE_OBJECT).where(FILE_OBJECT.TRIP_ID.eq(tripId)))
        .onConflictDoNothing()
        .execute();
  }
}

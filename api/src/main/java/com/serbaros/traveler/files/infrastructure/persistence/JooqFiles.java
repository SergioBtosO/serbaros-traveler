package com.serbaros.traveler.files.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.FileDeletion.FILE_DELETION;
import static com.serbaros.travelerdb.tables.FileObject.FILE_OBJECT;
import static java.time.ZoneOffset.UTC;
import static org.jooq.impl.DSL.row;
import static org.jooq.impl.DSL.val;

import com.serbaros.traveler.files.application.FileCatalog;
import com.serbaros.traveler.shared.application.port.Attachments;
import com.serbaros.traveler.shared.domain.FileRef;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jooq.Condition;
import org.jooq.DSLContext;

public class JooqFiles implements FileCatalog, Attachments {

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
  public Map<UUID, FileRef> find(UUID tripId, Set<UUID> fileIds) {
    return fileIds.isEmpty() ? new HashMap<>() : database.selectFrom(FILE_OBJECT)
        .where(FILE_OBJECT.TRIP_ID.eq(tripId), FILE_OBJECT.ID.in(fileIds))
        .fetchMap(FILE_OBJECT.ID, file ->
            new FileRef(file.getId(), file.getMimeType(), file.getSizeBytes(), file.getStatus()));
  }

  @Override
  public void discard(UUID tripId, UUID fileId, Instant now) {
    schedule(FILE_OBJECT.TRIP_ID.eq(tripId).and(FILE_OBJECT.ID.eq(fileId)), now);
    database.deleteFrom(FILE_OBJECT).where(FILE_OBJECT.TRIP_ID.eq(tripId), FILE_OBJECT.ID.eq(fileId)).execute();
  }

  @Override
  public void discardAll(UUID tripId, Instant now) {
    schedule(FILE_OBJECT.TRIP_ID.eq(tripId), now);
  }

  private void schedule(Condition files, Instant now) {
    database.insertInto(FILE_DELETION, FILE_DELETION.OBJECT_KEY, FILE_DELETION.REQUESTED_AT, FILE_DELETION.DELETE_AFTER)
        .select(database.select(FILE_OBJECT.OBJECT_KEY, val(now.atOffset(UTC)), val(now.plus(GRACE).atOffset(UTC)))
            .from(FILE_OBJECT).where(files))
        .onConflictDoNothing()
        .execute();
  }
}

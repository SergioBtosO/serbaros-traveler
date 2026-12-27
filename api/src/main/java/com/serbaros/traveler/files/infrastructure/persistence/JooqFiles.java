package com.serbaros.traveler.files.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.FileDeletion.FILE_DELETION;
import static com.serbaros.travelerdb.tables.FileObject.FILE_OBJECT;
import static java.time.ZoneOffset.UTC;
import static org.jooq.impl.DSL.row;
import static org.jooq.impl.DSL.sum;
import static org.jooq.impl.DSL.val;

import com.serbaros.traveler.files.application.FileCatalog;
import com.serbaros.traveler.files.application.port.FileStore;
import com.serbaros.traveler.shared.application.port.Attachments;
import com.serbaros.traveler.shared.domain.Codes;
import com.serbaros.traveler.shared.domain.FileFormat;
import com.serbaros.traveler.shared.domain.FilePurpose;
import com.serbaros.traveler.shared.domain.FileRef;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.travelerdb.tables.records.FileObjectRecord;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jooq.Condition;
import org.jooq.DSLContext;

public class JooqFiles implements FileCatalog, Attachments, FileStore {

  private static final Duration GRACE = Duration.ofDays(7);
  private static final int MAX_RETRY_HOURS = 24;
  private static final String READY = "ready";
  private static final String PENDING = "pending";

  private final DSLContext database;

  public JooqFiles(DSLContext database) {
    this.database = database;
  }

  // --- Para los demás módulos

  @Override
  public Map<UUID, FileRef> find(Map<UUID, UUID> fileByTrip) {
    return database.selectFrom(FILE_OBJECT)
        .where(row(FILE_OBJECT.TRIP_ID, FILE_OBJECT.ID).in(fileByTrip.entrySet().stream()
            .map(file -> row(file.getKey(), file.getValue())).toList()))
        .fetchMap(FILE_OBJECT.TRIP_ID, file -> toDomain(file).ref());
  }

  @Override
  public Map<UUID, FileRef> find(UUID tripId, Set<UUID> fileIds) {
    return fileIds.isEmpty() ? new HashMap<>() : database.selectFrom(FILE_OBJECT)
        .where(FILE_OBJECT.TRIP_ID.eq(tripId), FILE_OBJECT.ID.in(fileIds))
        .fetchMap(FILE_OBJECT.ID, file -> toDomain(file).ref());
  }

  @Override
  public void link(UUID tripId, UUID fileId, FilePurpose purpose) {
    StoredFile file = find(tripId, fileId)
        .orElseThrow(() -> new ProblemException(ProblemCode.REFERENCE_INVALID));
    if (file.linked() || file.purpose() != purpose) {
      throw new ProblemException(ProblemCode.FILE_NOT_ALLOWED);
    }
    if (!file.ready()) {
      throw new ProblemException(ProblemCode.FILE_NOT_READY);
    }
    database.update(FILE_OBJECT).set(FILE_OBJECT.LINKED, true).where(is(tripId, fileId)).execute();
  }

  @Override
  public void discard(UUID tripId, UUID fileId, Instant now) {
    remove(tripId, fileId, now, now.plus(GRACE));
  }

  @Override
  public void discardAll(UUID tripId, Instant now) {
    schedule(FILE_OBJECT.TRIP_ID.eq(tripId), now, now.plus(GRACE));
  }

  // --- Las fichas

  @Override
  public Optional<StoredFile> find(UUID tripId, UUID fileId) {
    return database.fetchOptional(FILE_OBJECT, is(tripId, fileId)).map(JooqFiles::toDomain);
  }

  @Override
  public List<StoredFile> listLinked(UUID tripId) {
    return database.selectFrom(FILE_OBJECT).where(FILE_OBJECT.TRIP_ID.eq(tripId), FILE_OBJECT.LINKED.isTrue())
        .orderBy(FILE_OBJECT.ID).fetch(JooqFiles::toDomain);
  }

  @Override
  public long usedBy(UUID userId) {
    BigDecimal bytes = database.select(sum(FILE_OBJECT.SIZE_BYTES)).from(FILE_OBJECT)
        .where(FILE_OBJECT.UPLOADED_BY.eq(userId)).fetchSingle().value1();
    return bytes == null ? 0 : bytes.longValueExact();
  }

  @Override
  public void addAll(UUID tripId, List<StoredFile> files, UUID uploadedBy, Instant now) {
    database.batchInsert(files.stream().map(file -> {
      var row = new FileObjectRecord();
      row.setTripId(tripId);
      row.setId(file.id());
      row.setPurpose(file.purpose().toString());
      row.setMimeType(file.format().toString());
      row.setSizeBytes(file.sizeBytes());
      row.setObjectKey(file.key());
      row.setStatus(file.ready() ? READY : PENDING);
      row.setSha256(file.sha256() == null ? null : Base64.getDecoder().decode(file.sha256()));
      row.setLinked(file.linked());
      row.setUploadedBy(uploadedBy);
      row.setCreatedAt(now.atOffset(UTC));
      row.setVerifiedAt(file.ready() ? now.atOffset(UTC) : null);
      return row;
    }).toList()).execute();
  }

  @Override
  public void verified(UUID tripId, UUID fileId, String key, String sha256, Instant now) {
    database.update(FILE_OBJECT)
        .set(FILE_OBJECT.STATUS, READY)
        .set(FILE_OBJECT.OBJECT_KEY, key)
        .set(FILE_OBJECT.SHA256, Base64.getDecoder().decode(sha256))
        .set(FILE_OBJECT.VERIFIED_AT, now.atOffset(UTC))
        .where(is(tripId, fileId)).execute();
  }

  @Override
  public void remove(UUID tripId, UUID fileId, Instant now, Instant deleteAfter) {
    schedule(is(tripId, fileId), now, deleteAfter);
    database.deleteFrom(FILE_OBJECT).where(is(tripId, fileId)).execute();
  }

  @Override
  public List<Unused> listUnused(Instant before, Instant importedBefore, int max) {
    return database.select(FILE_OBJECT.TRIP_ID, FILE_OBJECT.ID).from(FILE_OBJECT)
        .where(unused(before, importedBefore)).orderBy(FILE_OBJECT.CREATED_AT).limit(max)
        .fetch(file -> new Unused(file.value1(), file.value2()));
  }

  @Override
  public boolean isUnused(Unused file, Instant before, Instant importedBefore) {
    return database.fetchExists(FILE_OBJECT, is(file.trip(), file.file()).and(unused(before, importedBefore)));
  }

  private static Condition unused(Instant before, Instant importedBefore) {
    Condition waiting = FILE_OBJECT.STATUS.eq(PENDING).and(
        FILE_OBJECT.LINKED.isFalse().and(FILE_OBJECT.CREATED_AT.lt(before.atOffset(UTC)))
            .or(FILE_OBJECT.CREATED_AT.lt(importedBefore.atOffset(UTC))));
    return waiting.or(FILE_OBJECT.LINKED.isFalse().and(FILE_OBJECT.VERIFIED_AT.lt(before.atOffset(UTC))));
  }

  // --- Los objetos por borrar

  @Override
  public void scheduleDeletion(Collection<String> keys, Instant now, Instant deleteAfter) {
    var insert = database.insertInto(
        FILE_DELETION, FILE_DELETION.OBJECT_KEY, FILE_DELETION.REQUESTED_AT, FILE_DELETION.DELETE_AFTER);
    for (String key : keys) {
      insert = insert.values(key, now.atOffset(UTC), deleteAfter.atOffset(UTC));
    }
    if (!keys.isEmpty()) {
      insert.onConflictDoNothing().execute();
    }
  }

  private void schedule(Condition files, Instant now, Instant deleteAfter) {
    database.insertInto(FILE_DELETION, FILE_DELETION.OBJECT_KEY, FILE_DELETION.REQUESTED_AT, FILE_DELETION.DELETE_AFTER)
        .select(database.select(FILE_OBJECT.OBJECT_KEY, val(now.atOffset(UTC)), val(deleteAfter.atOffset(UTC)))
            .from(FILE_OBJECT).where(files))
        .onConflictDoNothing()
        .execute();
  }

  @Override
  public void keep(Collection<String> keys) {
    int kept = database.deleteFrom(FILE_DELETION).where(FILE_DELETION.OBJECT_KEY.in(keys)).execute();
    if (kept != keys.size()) {
      throw new IllegalStateException("Un objeto ya no estaba apuntado para borrarse");
    }
  }

  @Override
  public List<String> listDeletions(Instant now, int max) {
    return database.select(FILE_DELETION.OBJECT_KEY).from(FILE_DELETION)
        .where(FILE_DELETION.DELETE_AFTER.le(now.atOffset(UTC)))
        .orderBy(FILE_DELETION.DELETE_AFTER).limit(max).fetch(FILE_DELETION.OBJECT_KEY);
  }

  @Override
  public void deleted(String key) {
    database.deleteFrom(FILE_DELETION).where(FILE_DELETION.OBJECT_KEY.eq(key)).execute();
  }

  @Override
  public void postponeDeletion(String key, Instant now) {
    database.selectFrom(FILE_DELETION).where(FILE_DELETION.OBJECT_KEY.eq(key)).forUpdate().fetchOptional()
        .ifPresent(deletion -> {
          int attempts = deletion.getAttempts() + 1;
          deletion.setAttempts(attempts);
          deletion.setDeleteAfter(now.plus(Duration.ofHours(Math.min(attempts, MAX_RETRY_HOURS))).atOffset(UTC));
          deletion.update();
        });
  }

  private static Condition is(UUID tripId, UUID fileId) {
    return FILE_OBJECT.TRIP_ID.eq(tripId).and(FILE_OBJECT.ID.eq(fileId));
  }

  private static StoredFile toDomain(FileObjectRecord row) {
    return new StoredFile(row.getId(), Codes.of(FilePurpose.class, row.getPurpose()),
        Codes.of(FileFormat.class, row.getMimeType()), row.getSizeBytes(), row.getObjectKey(),
        row.getStatus().equals(READY),
        row.getSha256() == null ? null : Base64.getEncoder().encodeToString(row.getSha256()), row.getLinked());
  }
}

package com.serbaros.traveler.agenda.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.AgendaEntry.AGENDA_ENTRY;
import static com.serbaros.travelerdb.tables.Experience.EXPERIENCE;
import static java.time.ZoneOffset.UTC;
import static org.jooq.impl.DSL.noCondition;
import static org.jooq.impl.DSL.row;

import com.serbaros.traveler.agenda.application.port.AgendaStore;
import com.serbaros.traveler.agenda.domain.AgendaEntry;
import com.serbaros.traveler.agenda.domain.Experience;
import com.serbaros.traveler.agenda.domain.ItemKey;
import com.serbaros.traveler.files.application.FileReferences;
import com.serbaros.traveler.shared.domain.Codes;
import com.serbaros.traveler.shared.domain.FilePurpose;
import com.serbaros.traveler.shared.domain.Page;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.travelerdb.tables.records.AgendaEntryRecord;
import com.serbaros.travelerdb.tables.records.ExperienceRecord;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.jooq.DSLContext;

public class JooqAgenda implements AgendaStore, FileReferences {

  private final DSLContext database;

  public JooqAgenda(DSLContext database) {
    this.database = database;
  }

  @Override
  public Optional<AgendaEntry> findEntry(UUID tripId, UUID id) {
    return database.fetchOptional(AGENDA_ENTRY, AGENDA_ENTRY.TRIP_ID.eq(tripId), AGENDA_ENTRY.ID.eq(id))
        .map(JooqAgenda::toDomain);
  }

  @Override
  public List<AgendaEntry> listEntries(UUID tripId, Page.Position after, int max) {
    return database.selectFrom(AGENDA_ENTRY)
        .where(AGENDA_ENTRY.TRIP_ID.eq(tripId), after == null ? noCondition()
            : row(AGENDA_ENTRY.CREATED_AT, AGENDA_ENTRY.ID).gt(after.createdAt().atOffset(UTC), after.id()))
        .orderBy(AGENDA_ENTRY.CREATED_AT, AGENDA_ENTRY.ID).limit(max).fetch(JooqAgenda::toDomain);
  }

  @Override
  public int countEntries(UUID tripId) {
    return database.fetchCount(AGENDA_ENTRY, AGENDA_ENTRY.TRIP_ID.eq(tripId));
  }

  @Override
  public AgendaEntry addEntry(UUID tripId, AgendaEntry entry, UUID createdBy) {
    addEntries(tripId, List.of(entry), createdBy, entry.createdAt());
    return findEntry(tripId, entry.id()).orElseThrow();
  }

  @Override
  public void addEntries(UUID tripId, List<AgendaEntry> entries, UUID createdBy, Instant now) {
    database.batchInsert(entries.stream().map(entry -> {
      var row = columns(entry);
      row.setTripId(tripId);
      row.setId(entry.id());
      row.setCreatedAt(entry.createdAt().atOffset(UTC));
      row.setUpdatedAt(now.atOffset(UTC));
      row.setCreatedBy(createdBy);
      row.setUpdatedBy(createdBy);
      return row;
    }).toList()).execute();
  }

  @Override
  public AgendaEntry saveEntry(UUID tripId, AgendaEntry entry, UUID changedBy, Instant now) {
    int updated = database.update(AGENDA_ENTRY)
        .set(columns(entry))
        .set(AGENDA_ENTRY.VERSION, AGENDA_ENTRY.VERSION.plus(1))
        .set(AGENDA_ENTRY.UPDATED_AT, now.atOffset(UTC))
        .set(AGENDA_ENTRY.UPDATED_BY, changedBy)
        .where(AGENDA_ENTRY.TRIP_ID.eq(tripId), AGENDA_ENTRY.ID.eq(entry.id()),
            AGENDA_ENTRY.VERSION.eq(entry.version()))
        .execute();
    var saved = findEntry(tripId, entry.id());
    if (updated == 0) {
      throw ProblemException.versionConflict(
          "AgendaEntry", entry.id(), saved.map(AgendaEntry::version).orElse(null));
    }
    return saved.orElseThrow();
  }

  @Override
  public void deleteEntry(UUID tripId, UUID id) {
    database.deleteFrom(AGENDA_ENTRY).where(AGENDA_ENTRY.TRIP_ID.eq(tripId), AGENDA_ENTRY.ID.eq(id)).execute();
  }

  @Override
  public Optional<Experience> findExperience(UUID tripId, ItemKey key) {
    return database.fetchOptional(
        EXPERIENCE, EXPERIENCE.TRIP_ID.eq(tripId), EXPERIENCE.ITEM_KEY.eq(key.value())).map(JooqAgenda::toDomain);
  }

  @Override
  public List<Experience> listExperiences(UUID tripId, ItemKey after, int max) {
    return database.selectFrom(EXPERIENCE)
        .where(EXPERIENCE.TRIP_ID.eq(tripId),
            after == null ? noCondition() : EXPERIENCE.ITEM_KEY.gt(after.value()))
        .orderBy(EXPERIENCE.ITEM_KEY).limit(max).fetch(JooqAgenda::toDomain);
  }

  @Override
  public int countExperiences(UUID tripId) {
    return database.fetchCount(EXPERIENCE, EXPERIENCE.TRIP_ID.eq(tripId));
  }

  @Override
  public Experience saveExperience(UUID tripId, Experience experience, UUID changedBy, Instant now) {
    var row = columns(experience, changedBy, now);
    String key = experience.key().value();
    int saved;
    if (experience.version() == 0) {
      row.setTripId(tripId);
      row.setItemKey(key);
      row.setCreatedAt(now.atOffset(UTC));
      row.setCreatedBy(changedBy);
      saved = database.insertInto(EXPERIENCE).set(row).onConflictDoNothing().execute();
    } else {
      saved = database.update(EXPERIENCE).set(row).set(EXPERIENCE.VERSION, EXPERIENCE.VERSION.plus(1))
          .where(EXPERIENCE.TRIP_ID.eq(tripId), EXPERIENCE.ITEM_KEY.eq(key),
              EXPERIENCE.VERSION.eq(experience.version())).execute();
    }
    var stored = findExperience(tripId, experience.key());
    if (saved == 0) {
      throw ProblemException.versionConflict("Experience", key, stored.map(Experience::version).orElse(null));
    }
    return stored.orElseThrow();
  }

  @Override
  public void addExperiences(UUID tripId, Map<Experience, Instant> createdAt, UUID createdBy, Instant now) {
    database.batchInsert(createdAt.entrySet().stream().map(entry -> {
      var row = columns(entry.getKey(), createdBy, now);
      row.setTripId(tripId);
      row.setItemKey(entry.getKey().key().value());
      row.setCreatedAt(entry.getValue().atOffset(UTC));
      row.setCreatedBy(createdBy);
      return row;
    }).toList()).execute();
  }

  private static ExperienceRecord columns(Experience experience, UUID changedBy, Instant now) {
    var row = new ExperienceRecord();
    row.setDone(experience.done());
    row.setRating(experience.rating() == null ? null : experience.rating().shortValue());
    row.setReview(experience.review());
    row.setPhotoFileId(experience.photoFileId());
    row.setUpdatedAt(now.atOffset(UTC));
    row.setUpdatedBy(changedBy);
    return row;
  }

  @Override
  public FilePurpose purpose() {
    return FilePurpose.EXPERIENCE_PHOTO;
  }

  @Override
  public void clear(UUID tripId, UUID fileId, Instant now) {
    database.update(EXPERIENCE)
        .setNull(EXPERIENCE.PHOTO_FILE_ID)
        .set(EXPERIENCE.VERSION, EXPERIENCE.VERSION.plus(1))
        .set(EXPERIENCE.UPDATED_AT, now.atOffset(UTC))
        .setNull(EXPERIENCE.UPDATED_BY)
        .where(EXPERIENCE.TRIP_ID.eq(tripId), EXPERIENCE.PHOTO_FILE_ID.eq(fileId)).execute();
  }

  @Override
  public void deleteExperience(UUID tripId, ItemKey key) {
    database.deleteFrom(EXPERIENCE)
        .where(EXPERIENCE.TRIP_ID.eq(tripId), EXPERIENCE.ITEM_KEY.eq(key.value())).execute();
  }

  private static AgendaEntryRecord columns(AgendaEntry entry) {
    var details = entry.details();
    var row = new AgendaEntryRecord();
    row.setDate(details.date());
    row.setTime(details.time());
    row.setType(details.type().toString());
    row.setTitle(details.title());
    row.setLocation(details.location());
    row.setNotes(details.notes());
    return row;
  }

  private static AgendaEntry toDomain(AgendaEntryRecord row) {
    return new AgendaEntry(row.getId(), row.getVersion(), new AgendaEntry.Details(row.getDate(), row.getTime(),
        Codes.of(AgendaEntry.Type.class, row.getType()), row.getTitle(), row.getLocation(), row.getNotes()),
        row.getCreatedAt().toInstant());
  }

  private static Experience toDomain(ExperienceRecord row) {
    return new Experience(new ItemKey(row.getItemKey()), row.getVersion(), row.getDone(),
        row.getRating() == null ? null : row.getRating().intValue(), row.getReview(), row.getPhotoFileId());
  }
}

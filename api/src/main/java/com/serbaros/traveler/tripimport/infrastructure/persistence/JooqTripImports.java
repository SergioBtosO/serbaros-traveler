package com.serbaros.traveler.tripimport.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.TripImport.TRIP_IMPORT;
import static java.time.ZoneOffset.UTC;

import com.serbaros.travelerdb.tables.records.TripImportRecord;
import com.serbaros.traveler.tripimport.domain.ImportNotice;
import com.serbaros.traveler.tripimport.domain.TripImport;
import com.serbaros.traveler.tripimport.application.port.TripImportStore;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.jooq.DSLContext;
import org.jooq.JSONB;
import tools.jackson.databind.json.JsonMapper;

public class JooqTripImports implements TripImportStore {

  private static final int BUNDLE_VERSION = 1;

  private final DSLContext database;
  private final JsonMapper json;

  public JooqTripImports(DSLContext database, JsonMapper json) {
    this.database = database;
    this.json = json;
  }

  @Override
  public Optional<Stored> find(UUID tripId, UUID userId) {
    return database.fetchOptional(TRIP_IMPORT, TRIP_IMPORT.USER_ID.eq(userId), TRIP_IMPORT.TRIP_ID.eq(tripId))
        .map(row -> new Stored(new TripImport(tripId,
            List.of(json.readValue(row.getNotices().data(), ImportNotice[].class)), row.getCreatedAt().toInstant()),
            row.getIdempotencyKey(), Base64.getEncoder().encodeToString(row.getPayloadSha256())));
  }

  @Override
  public void add(UUID userId, Stored stored, Map<String, Integer> counts) {
    var row = new TripImportRecord();
    row.setUserId(userId);
    row.setTripId(stored.tripImport().tripId());
    row.setIdempotencyKey(stored.key());
    row.setPayloadSha256(Base64.getDecoder().decode(stored.digest()));
    row.setBundleVersion(BUNDLE_VERSION);
    row.setStatus("completed");
    row.setCounts(JSONB.jsonb(json.writeValueAsString(counts)));
    row.setNotices(JSONB.jsonb(json.writeValueAsString(stored.tripImport().notices())));
    row.setCreatedAt(stored.tripImport().createdAt().atOffset(UTC));
    database.insertInto(TRIP_IMPORT).set(row).execute();
  }
}

package com.serbaros.traveler.tripimport.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.TripImport.TRIP_IMPORT;
import static java.time.ZoneOffset.UTC;

import com.serbaros.travelerdb.tables.records.TripImportRecord;
import com.serbaros.traveler.tripimport.domain.ImportNotice;
import com.serbaros.traveler.tripimport.domain.TripImport;
import com.serbaros.traveler.tripimport.application.ImportNotices;
import com.serbaros.traveler.tripimport.application.port.TripImportStore;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.jooq.DSLContext;
import org.jooq.JSONB;
import tools.jackson.databind.json.JsonMapper;

public class JooqTripImports implements TripImportStore, ImportNotices {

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
        .map(row -> new Stored(new TripImport(tripId, List.of(), notices(row), row.getCreatedAt().toInstant()),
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

    row.setCounts(JSONB.jsonb(json.writeValueAsString(counts)));
    row.setNotices(JSONB.jsonb(json.writeValueAsString(stored.tripImport().notices())));
    row.setCreatedAt(stored.tripImport().createdAt().atOffset(UTC));
    database.insertInto(TRIP_IMPORT).set(row).execute();
  }

  /** Un solo aviso, con cuántos van. Quien lo llama tiene bloqueado el viaje. */
  @Override
  public void filesNotReceived(UUID tripId) {
    database.fetch(TRIP_IMPORT, TRIP_IMPORT.TRIP_ID.eq(tripId)).forEach(row -> {
      List<ImportNotice> notices = new ArrayList<>(notices(row));
      int before = notices.stream().filter(JooqTripImports::isMissingFiles).mapToInt(ImportNotice::count).sum();
      notices.removeIf(JooqTripImports::isMissingFiles);
      notices.add(new ImportNotice(ImportNotice.Code.FILES_NOT_RECEIVED, before + 1, null));
      row.setNotices(JSONB.jsonb(json.writeValueAsString(notices)));
      row.update();
    });
  }

  private static boolean isMissingFiles(ImportNotice notice) {
    return notice.code() == ImportNotice.Code.FILES_NOT_RECEIVED;
  }

  private List<ImportNotice> notices(TripImportRecord row) {
    return List.of(json.readValue(row.getNotices().data(), ImportNotice[].class));
  }
}

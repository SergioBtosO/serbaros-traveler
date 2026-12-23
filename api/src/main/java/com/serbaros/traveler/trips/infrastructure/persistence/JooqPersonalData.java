package com.serbaros.traveler.trips.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.MemberPersonalData.MEMBER_PERSONAL_DATA;
import static java.time.ZoneOffset.UTC;

import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.trips.application.port.PersonalDataStore;
import com.serbaros.traveler.trips.domain.PersonalData;
import com.serbaros.traveler.trips.domain.PersonalDataSheet;
import com.serbaros.travelerdb.tables.records.MemberPersonalDataRecord;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.jooq.Condition;
import org.jooq.DSLContext;

public class JooqPersonalData implements PersonalDataStore {

  private final DSLContext database;

  public JooqPersonalData(DSLContext database) {
    this.database = database;
  }

  @Override
  public Optional<PersonalDataSheet> find(UUID tripId, UUID memberId) {
    return database.fetchOptional(MEMBER_PERSONAL_DATA, is(tripId, memberId)).map(JooqPersonalData::toDomain);
  }

  @Override
  public PersonalDataSheet add(UUID tripId, UUID memberId, PersonalData data, UUID createdBy, Instant now) {
    var row = row(data, createdBy, now);
    row.setTripId(tripId);
    row.setMemberId(memberId);
    row.setCreatedAt(now.atOffset(UTC));
    row.setCreatedBy(createdBy);
    return database.insertInto(MEMBER_PERSONAL_DATA).set(row).returning().fetchSingle(JooqPersonalData::toDomain);
  }

  @Override
  public PersonalDataSheet save(UUID tripId, UUID memberId, PersonalDataSheet sheet, UUID changedBy, Instant now) {
    return database.update(MEMBER_PERSONAL_DATA)
        .set(row(sheet.data(), changedBy, now))
        .set(MEMBER_PERSONAL_DATA.VERSION, MEMBER_PERSONAL_DATA.VERSION.plus(1))
        .where(is(tripId, memberId), MEMBER_PERSONAL_DATA.VERSION.eq(sheet.version()))
        .returning().fetchOptional(JooqPersonalData::toDomain)
        .orElseThrow(() -> ProblemException.versionConflict("MemberPersonalData", memberId,
            find(tripId, memberId).map(PersonalDataSheet::version).orElse(null)));
  }

  private static MemberPersonalDataRecord row(PersonalData data, UUID changedBy, Instant now) {
    var row = new MemberPersonalDataRecord();
    row.setBirthDate(data.birthDate());
    row.setDocument(data.document());
    row.setCity(data.city());
    row.setCountry(data.country());
    row.setPhone(data.phone());
    row.setEmail(data.email());
    row.setUpdatedAt(now.atOffset(UTC));
    row.setUpdatedBy(changedBy);
    return row;
  }

  private static Condition is(UUID tripId, UUID memberId) {
    return MEMBER_PERSONAL_DATA.TRIP_ID.eq(tripId).and(MEMBER_PERSONAL_DATA.MEMBER_ID.eq(memberId));
  }

  private static PersonalDataSheet toDomain(MemberPersonalDataRecord row) {
    return new PersonalDataSheet(row.getVersion(), new PersonalData(row.getBirthDate(), row.getDocument(),
        row.getCity(), row.getCountry(), row.getPhone(), row.getEmail()));
  }
}

package com.serbaros.traveler.trips.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.Trip.TRIP;
import static com.serbaros.travelerdb.tables.TripGroup.TRIP_GROUP;
import static com.serbaros.travelerdb.tables.TripGroupMember.TRIP_GROUP_MEMBER;
import static com.serbaros.travelerdb.tables.TripMember.TRIP_MEMBER;
import static com.serbaros.travelerdb.tables.TripOrigin.TRIP_ORIGIN;
import static java.time.ZoneOffset.UTC;
import static org.jooq.impl.DSL.any;
import static org.jooq.impl.DSL.count;
import static org.jooq.impl.DSL.field;
import static org.jooq.impl.DSL.max;
import static org.jooq.impl.DSL.noCondition;
import static org.jooq.impl.DSL.row;

import com.serbaros.traveler.files.application.FileReferences;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.domain.Codes;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.FilePurpose;
import com.serbaros.traveler.shared.domain.GeoPoint;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.Names;
import com.serbaros.traveler.shared.domain.Page;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.TransportMode;
import com.serbaros.traveler.trips.application.TripTitles;
import com.serbaros.traveler.trips.application.port.TripStore;
import com.serbaros.traveler.trips.domain.BudgetGoal;
import com.serbaros.traveler.trips.domain.Group;
import com.serbaros.traveler.trips.domain.Itinerary;
import com.serbaros.traveler.trips.domain.Member;
import com.serbaros.traveler.trips.domain.MemberFields;
import com.serbaros.traveler.trips.domain.MemberRole;
import com.serbaros.traveler.trips.domain.Origin;
import com.serbaros.traveler.trips.domain.Residence;
import com.serbaros.traveler.trips.domain.Trip;
import com.serbaros.traveler.trips.domain.TripDefinition;
import com.serbaros.traveler.trips.domain.TripSummary;
import com.serbaros.travelerdb.tables.records.TripGroupMemberRecord;
import com.serbaros.travelerdb.tables.records.TripGroupRecord;
import com.serbaros.travelerdb.tables.records.TripMemberRecord;
import com.serbaros.travelerdb.tables.records.TripOriginRecord;
import com.serbaros.travelerdb.tables.records.TripRecord;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.jooq.Condition;
import org.jooq.DSLContext;
import org.jooq.JSONB;
import org.jooq.TableField;
import org.springframework.dao.DataIntegrityViolationException;
import tools.jackson.databind.json.JsonMapper;

/**
 * Las posiciones no se renumeran: quien llega va detrás del último. Así el orden de alta se conserva
 * aunque alguien se vaya.
 */
public class JooqTrips implements TripLock, TripTitles, TripStore, FileReferences {

  private static final String FOREIGN_KEY_VIOLATION = "23503";

  private final DSLContext database;
  private final JsonMapper json;

  public JooqTrips(DSLContext database, JsonMapper json) {
    this.database = database;
    this.json = json;
  }

  @Override
  public void lock(UUID tripId) {
    database.select(TRIP.ID).from(TRIP).where(TRIP.ID.eq(tripId)).forUpdate().execute();
  }

  @Override
  public void share(UUID tripId) {
    database.select(TRIP.ID).from(TRIP).where(TRIP.ID.eq(tripId)).forShare().execute();
  }

  @Override
  public Optional<String> title(UUID tripId) {
    return database.select(TRIP.TITLE).from(TRIP).where(TRIP.ID.eq(tripId)).fetchOptional(TRIP.TITLE);
  }

  /** Bloquea la fila en modo compartido: así nadie cambia lo demás entre una consulta y otra. */
  @Override
  public Optional<Trip> find(UUID tripId) {
    return database.selectFrom(TRIP).where(TRIP.ID.eq(tripId)).forShare().fetchOptional(this::toDomain);
  }

  @Override
  public List<TripSummary> list(Collection<UUID> tripIds, Page.Position after, int max) {
    var active = field(database.select(count()).from(TRIP_MEMBER)
        .where(TRIP_MEMBER.TRIP_ID.eq(TRIP.ID), TRIP_MEMBER.STATUS.ne(Member.Status.INACTIVE.toString())));
    return database.select(TRIP, active).from(TRIP)
        .where(TRIP.ID.eq(any(tripIds.toArray(UUID[]::new))), after == null ? noCondition()
            : row(TRIP.CREATED_AT, TRIP.ID).gt(after.createdAt().atOffset(UTC), after.id()))
        .orderBy(TRIP.CREATED_AT, TRIP.ID)
        .limit(max)
        .fetch(found -> {
          TripRecord trip = found.value1();
          return new TripSummary(trip.getId(), trip.getVersion(), trip.getTitle(), trip.getStartDate(),
              trip.getEndDate(), trip.getCoverFileId(), found.value2(), trip.getCreatedAt().toInstant(),
              trip.getUpdatedAt().toInstant());
        });
  }

  @Override
  public boolean add(Trip trip, UUID createdBy) {
    var row = columns(trip);
    row.setId(trip.id());
    row.setCreatedAt(trip.createdAt().atOffset(UTC));
    row.setUpdatedAt(trip.updatedAt().atOffset(UTC));
    row.setCreatedBy(createdBy);
    row.setUpdatedBy(createdBy);
    if (database.insertInto(TRIP).set(row).onConflictDoNothing().execute() == 0) {
      return false;
    }
    saveOrigins(trip.id(), List.of(), trip.origins());
    saveMembers(trip.id(), List.of(), trip.members());
    saveGroups(trip.id(), List.of(), trip.groups());
    return true;
  }

  @Override
  public FilePurpose purpose() {
    return FilePurpose.COVER;
  }

  @Override
  public void clear(UUID tripId, UUID fileId, Instant now) {
    database.update(TRIP)
        .setNull(TRIP.COVER_FILE_ID)
        .set(TRIP.VERSION, TRIP.VERSION.plus(1))
        .set(TRIP.UPDATED_AT, now.atOffset(UTC))
        .setNull(TRIP.UPDATED_BY)
        .where(TRIP.ID.eq(tripId), TRIP.COVER_FILE_ID.eq(fileId)).execute();
  }

  @Override
  public Trip save(Trip before, Trip after, UUID changedBy, Instant now) {
    UUID tripId = before.id();
    int updated = database.update(TRIP)
        .set(columns(after))
        .set(TRIP.VERSION, TRIP.VERSION.plus(1))
        .set(TRIP.UPDATED_AT, now.atOffset(UTC))
        .set(TRIP.UPDATED_BY, changedBy)
        .where(TRIP.ID.eq(tripId), TRIP.VERSION.eq(before.version()))
        .execute();
    if (updated == 0) {
      throw ProblemException.versionConflict("Trip", tripId, database.select(TRIP.VERSION).from(TRIP)
          .where(TRIP.ID.eq(tripId)).fetchOne(TRIP.VERSION));
    }
    // El orden importa: un integrante cita a su origen, y un grupo a sus integrantes.
    if (!before.groups().equals(after.groups())) {
      database.deleteFrom(TRIP_GROUP_MEMBER).where(TRIP_GROUP_MEMBER.TRIP_ID.eq(tripId)).execute();
      database.deleteFrom(TRIP_GROUP).where(TRIP_GROUP.TRIP_ID.eq(tripId),
          TRIP_GROUP.ID.notIn(after.groups().stream().map(Group::id).toList())).execute();
    }
    saveOrigins(tripId, before.origins(), after.origins());
    saveMembers(tripId, before.members(), after.members());
    database.deleteFrom(TRIP_ORIGIN).where(TRIP_ORIGIN.TRIP_ID.eq(tripId),
        TRIP_ORIGIN.ID.in(missing(before.origins(), after.origins(), Origin::id))).execute();
    if (!before.groups().equals(after.groups())) {
      saveGroups(tripId, before.groups(), after.groups());
    }
    return find(tripId).orElseThrow();
  }

  @Override
  public void delete(UUID tripId) {
    database.deleteFrom(TRIP).where(TRIP.ID.eq(tripId)).execute();
  }

  private void saveOrigins(UUID tripId, List<Origin> before, List<Origin> after) {
    int next = nextPosition(TRIP_ORIGIN.POSITION, TRIP_ORIGIN.TRIP_ID.eq(tripId));
    Set<UUID> known = ids(before, Origin::id);
    for (Origin origin : changed(before, after)) {
      var row = new TripOriginRecord();
      row.setName(origin.name());
      row.setNameKey(Names.key(origin.name()));
      row.setCountryName(origin.countryName());
      row.setLat(origin.point() == null ? null : origin.point().lat());
      row.setLon(origin.point() == null ? null : origin.point().lon());
      row.setJoinStopId(origin.preferences().joinStopId());
      row.setLeaveStopId(origin.preferences().leaveStopId());
      row.setArrivalMode(code(origin.preferences().arrivalMode()));
      row.setDepartureMode(code(origin.preferences().departureMode()));
      if (known.contains(origin.id())) {
        database.update(TRIP_ORIGIN).set(row)
            .where(TRIP_ORIGIN.TRIP_ID.eq(tripId), TRIP_ORIGIN.ID.eq(origin.id())).execute();
      } else {
        row.setTripId(tripId);
        row.setId(origin.id());
        row.setPosition(next++);
        database.insertInto(TRIP_ORIGIN).set(row).execute();
      }
    }
  }

  private void saveMembers(UUID tripId, List<Member> before, List<Member> after) {
    var removed = missing(before, after, Member::id);
    if (!removed.isEmpty()) {
      removeMembers(tripId, removed);
    }
    int next = nextPosition(TRIP_MEMBER.POSITION, TRIP_MEMBER.TRIP_ID.eq(tripId));
    Set<UUID> known = ids(before, Member::id);
    for (Member member : changed(before, after)) {
      var row = new TripMemberRecord();
      row.setName(member.name());
      row.setRole(code(member.role()));
      row.setStatus(code(member.status()));
      row.setColor(member.color());
      row.setLivesIn(code(member.livesIn().kind()));
      row.setOriginId(member.livesIn().originId());
      row.setJoinStopId(member.itinerary().joinStopId());
      row.setLeaveStopId(member.itinerary().leaveStopId());
      row.setArrivalMode(code(member.itinerary().arrivalMode()));
      row.setDepartureMode(code(member.itinerary().departureMode()));
      row.setReturnTo(member.itinerary().returnTo());
      if (known.contains(member.id())) {
        database.update(TRIP_MEMBER).set(row)
            .where(TRIP_MEMBER.TRIP_ID.eq(tripId), TRIP_MEMBER.ID.eq(member.id())).execute();
      } else {
        row.setTripId(tripId);
        row.setId(member.id());
        row.setPosition(next++);
        database.insertInto(TRIP_MEMBER).set(row).execute();
      }
    }
  }

  /** Partidas, pagos y aportes son de otros módulos: que no lo citen lo dicen sus claves foráneas (D-16). */
  private void removeMembers(UUID tripId, Collection<UUID> memberIds) {
    try {
      database.deleteFrom(TRIP_MEMBER).where(TRIP_MEMBER.TRIP_ID.eq(tripId), TRIP_MEMBER.ID.in(memberIds)).execute();
    } catch (DataIntegrityViolationException violation) {
      if (violation.getMostSpecificCause() instanceof SQLException cause
          && FOREIGN_KEY_VIOLATION.equals(cause.getSQLState())) {
        throw new ProblemException(ProblemCode.MEMBER_HAS_REFERENCES);
      }
      throw violation;
    }
  }

  private void saveGroups(UUID tripId, List<Group> before, List<Group> after) {
    int next = nextPosition(TRIP_GROUP.POSITION, TRIP_GROUP.TRIP_ID.eq(tripId));
    Set<UUID> known = ids(before, Group::id);
    List<TripGroupMemberRecord> people = new ArrayList<>();
    for (Group group : after) {
      var row = new TripGroupRecord();
      row.setName(group.name());
      row.setTypes(group.types().stream().map(Object::toString).toArray(String[]::new));
      if (known.contains(group.id())) {
        database.update(TRIP_GROUP).set(row)
            .where(TRIP_GROUP.TRIP_ID.eq(tripId), TRIP_GROUP.ID.eq(group.id())).execute();
      } else {
        row.setTripId(tripId);
        row.setId(group.id());
        row.setPosition(next++);
        database.insertInto(TRIP_GROUP).set(row).execute();
      }
      for (int position = 0; position < group.memberIds().size(); position++) {
        people.add(new TripGroupMemberRecord(tripId, group.id(), group.memberIds().get(position), position));
      }
    }
    if (!people.isEmpty()) {
      database.batchInsert(people).execute();
    }
  }

  private int nextPosition(TableField<?, Integer> position, Condition trip) {
    Integer last = database.select(max(position)).from(position.getTable()).where(trip).fetchSingle().value1();
    return last == null ? 0 : last + 1;
  }

  private static <T> List<T> changed(List<T> before, List<T> after) {
    var same = new HashSet<>(before);
    return after.stream().filter(item -> !same.contains(item)).toList();
  }

  private static <T> Set<UUID> missing(List<T> before, List<T> after, Function<T, UUID> id) {
    var gone = ids(before, id);
    gone.removeAll(ids(after, id));
    return gone;
  }

  private static <T> Set<UUID> ids(List<T> items, Function<T, UUID> id) {
    return items.stream().map(id).collect(Collectors.toCollection(HashSet::new));
  }

  private static String code(Enum<?> value) {
    return value == null ? null : value.toString();
  }

  private TripRecord columns(Trip trip) {
    var definition = trip.definition();
    var goal = trip.budgetGoal();
    var row = new TripRecord();
    row.setTitle(definition.title());
    row.setStartDate(definition.startDate());
    row.setEndDate(definition.endDate());
    row.setMembersMin((short) definition.membersMin());
    row.setMembersMax((short) definition.membersMax());
    row.setBaseCurrency(definition.baseCurrency().name());
    row.setGoalScope(goal == null ? null : code(goal.scope()));
    row.setGoalMinor(goal == null ? null : goal.amount().amountMinor());
    row.setGoalCurrency(goal == null ? null : goal.amount().currency().name());
    row.setCoverFileId(trip.coverFileId());
    row.setFieldsConfig(JSONB.jsonb(json.writeValueAsString(trip.fieldsConfig())));
    return row;
  }

  private Trip toDomain(TripRecord row) {
    UUID tripId = row.getId();
    var definition = new TripDefinition(row.getTitle(), row.getStartDate(), row.getEndDate(), row.getMembersMin(),
        row.getMembersMax(), Currency.valueOf(row.getBaseCurrency()));
    var goal = row.getGoalMinor() == null ? null : new BudgetGoal(
        Codes.of(BudgetGoal.Scope.class, row.getGoalScope()),
        new Money(row.getGoalMinor(), Currency.valueOf(row.getGoalCurrency())));
    var people = database.selectFrom(TRIP_GROUP_MEMBER).where(TRIP_GROUP_MEMBER.TRIP_ID.eq(tripId))
        .orderBy(TRIP_GROUP_MEMBER.POSITION).fetchGroups(TRIP_GROUP_MEMBER.GROUP_ID, TRIP_GROUP_MEMBER.MEMBER_ID);
    return new Trip(tripId, row.getVersion(), definition, goal, row.getCoverFileId(),
        json.readValue(row.getFieldsConfig().data(), MemberFields.class),
        database.selectFrom(TRIP_MEMBER).where(TRIP_MEMBER.TRIP_ID.eq(tripId)).orderBy(TRIP_MEMBER.POSITION)
            .fetch(JooqTrips::toDomain),
        database.selectFrom(TRIP_ORIGIN).where(TRIP_ORIGIN.TRIP_ID.eq(tripId)).orderBy(TRIP_ORIGIN.POSITION)
            .fetch(JooqTrips::toDomain),
        database.selectFrom(TRIP_GROUP).where(TRIP_GROUP.TRIP_ID.eq(tripId)).orderBy(TRIP_GROUP.POSITION)
            .fetch(group -> new Group(group.getId(), group.getName(),
                Arrays.stream(group.getTypes()).map(type -> Codes.of(Group.Type.class, type)).toList(),
                people.getOrDefault(group.getId(), List.of()))),
        row.getCreatedAt().toInstant(), row.getUpdatedAt().toInstant());
  }

  private static Member toDomain(TripMemberRecord row) {
    return new Member(row.getId(), row.getName(), Codes.of(MemberRole.class, row.getRole()),
        Codes.of(Member.Status.class, row.getStatus()), row.getColor(),
        new Residence(Codes.of(Residence.Kind.class, row.getLivesIn()), row.getOriginId()),
        new Itinerary(row.getJoinStopId(), row.getLeaveStopId(), Codes.of(TransportMode.class, row.getArrivalMode()),
            Codes.of(TransportMode.class, row.getDepartureMode()), row.getReturnTo()));
  }

  private static Origin toDomain(TripOriginRecord row) {
    return new Origin(row.getId(), row.getName(), row.getCountryName(),
        row.getLat() == null ? null : new GeoPoint(row.getLat(), row.getLon()),
        new Origin.Preferences(row.getJoinStopId(), row.getLeaveStopId(),
            Codes.of(TransportMode.class, row.getArrivalMode()), Codes.of(TransportMode.class, row.getDepartureMode())));
  }
}

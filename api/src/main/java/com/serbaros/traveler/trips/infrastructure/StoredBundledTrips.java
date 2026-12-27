package com.serbaros.traveler.trips.infrastructure;

import com.serbaros.traveler.tripimport.application.BundleCodes;
import com.serbaros.traveler.tripimport.application.BundledTrips;
import com.serbaros.traveler.tripimport.application.TripBundle;
import com.serbaros.traveler.trips.application.port.PersonalDataStore;
import com.serbaros.traveler.trips.application.port.TripEvents;
import com.serbaros.traveler.trips.application.port.TripStore;
import com.serbaros.traveler.trips.domain.BudgetGoal;
import com.serbaros.traveler.trips.domain.FieldRequirement;
import com.serbaros.traveler.trips.domain.Group;
import com.serbaros.traveler.trips.domain.Itinerary;
import com.serbaros.traveler.trips.domain.Member;
import com.serbaros.traveler.trips.domain.MemberFields;
import com.serbaros.traveler.trips.domain.MemberRole;
import com.serbaros.traveler.trips.domain.Origin;
import com.serbaros.traveler.trips.domain.PersonalData;
import com.serbaros.traveler.trips.domain.Residence;
import com.serbaros.traveler.trips.domain.Trip;
import com.serbaros.traveler.trips.domain.TripDefinition;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** El viaje subido, su gente y sus datos personales. No se le piden los campos obligatorios: no son retroactivos. */
public class StoredBundledTrips implements BundledTrips {

  private final TripStore trips;
  private final PersonalDataStore sheets;
  private final TripEvents events;

  public StoredBundledTrips(TripStore trips, PersonalDataStore sheets, TripEvents events) {
    this.trips = trips;
    this.sheets = sheets;
    this.events = events;
  }

  @Override
  public boolean add(TripBundle bundle, UUID userId, Instant now) {
    var trip = bundle.trip();
    if (!trips.add(toDomain(trip, now), userId)) {
      return false;
    }
    for (var person : bundle.personalData()) {
      var data = new PersonalData(person.birthDate(), person.document(), person.city(), person.country(),
          person.phone(), person.email());
      if (!data.equals(PersonalData.EMPTY)) {
        sheets.add(trip.id(), person.memberId(), data, userId, now);
        events.record(TripEvents.Event.PERSONAL_DATA_CHANGED, userId, trip.id(), person.memberId());
      }
    }
    return true;
  }

  @Override
  public TripBundle.TripData read(UUID tripId) {
    Trip trip = trips.find(tripId).orElseThrow();
    var definition = trip.definition();
    var goal = trip.budgetGoal();
    var fields = trip.fieldsConfig();
    return new TripBundle.TripData(tripId, trip.createdAt(), definition.title(), definition.startDate(),
        definition.endDate(), definition.membersMin(), definition.membersMax(), definition.baseCurrency(),
        goal == null ? null : goal.scope().toString(), goal == null ? null : goal.amount(), trip.coverFileId(),
        new TripBundle.FieldRequirements(fields.birthDate().toString(), fields.document().toString(),
            fields.city().toString(), fields.country().toString(), fields.phone().toString(),
            fields.email().toString()),
        trip.members().stream().map(StoredBundledTrips::toBundle).toList(),
        trip.origins().stream().map(StoredBundledTrips::toBundle).toList(),
        trip.groups().stream().map(group -> new TripBundle.Group(group.id(), group.name(),
            group.types().stream().map(Group.Type::toString).toList(), group.memberIds())).toList());
  }

  @Override
  public List<TripBundle.PersonalData> readPersonalData(UUID tripId, Set<UUID> memberIds) {
    return memberIds.stream().flatMap(memberId -> sheets.find(tripId, memberId).stream().map(sheet -> {
      var data = sheet.data();
      return new TripBundle.PersonalData(memberId, data.birthDate(), data.document(), data.city(), data.country(),
          data.phone(), data.email());
    })).toList();
  }

  private static TripBundle.Member toBundle(Member member) {
    var journey = member.itinerary();
    return new TripBundle.Member(member.id(), member.name(), member.role().toString(), member.status().toString(),
        member.color(), member.livesIn().kind().toString(), member.livesIn().originId(),
        new TripBundle.Journey(journey.joinStopId(), journey.leaveStopId(), journey.arrivalMode(),
            journey.departureMode()), journey.returnTo());
  }

  private static TripBundle.Origin toBundle(Origin origin) {
    var journey = origin.preferences();
    return new TripBundle.Origin(origin.id(), origin.name(), origin.countryName(), origin.point(),
        new TripBundle.Journey(journey.joinStopId(), journey.leaveStopId(), journey.arrivalMode(),
            journey.departureMode()));
  }

  private static Trip toDomain(TripBundle.TripData trip, Instant now) {
    var fields = trip.fields();
    return new Trip(trip.id(), 1,
        new TripDefinition(trip.title(), trip.startDate(), trip.endDate(), trip.membersMin(), trip.membersMax(),
            trip.baseCurrency()),
        trip.goal() == null ? null
            : new BudgetGoal(BundleCodes.of(BudgetGoal.Scope.class, trip.goalScope()), trip.goal()),
        trip.coverFileId(),
        new MemberFields(requirement(fields.birthDate()), requirement(fields.document()), requirement(fields.city()),
            requirement(fields.country()), requirement(fields.phone()), requirement(fields.email())),
        trip.members().stream().map(StoredBundledTrips::toDomain).toList(),
        trip.origins().stream().map(StoredBundledTrips::toDomain).toList(),
        trip.groups().stream().map(group -> new Group(group.id(), group.name(),
            group.types().stream().map(type -> BundleCodes.of(Group.Type.class, type)).toList(),
            group.memberIds())).toList(),
        trip.createdAt(), now);
  }

  private static Member toDomain(TripBundle.Member member) {
    var journey = member.journey();
    return new Member(member.id(), member.name(), BundleCodes.of(MemberRole.class, member.role()),
        BundleCodes.of(Member.Status.class, member.status()), member.color(),
        new Residence(BundleCodes.of(Residence.Kind.class, member.livesIn()), member.originId()),
        new Itinerary(journey.joinStopId(), journey.leaveStopId(), journey.arrivalMode(), journey.departureMode(),
            member.returnTo()));
  }

  private static Origin toDomain(TripBundle.Origin origin) {
    var journey = origin.journey();
    return new Origin(origin.id(), origin.name(), origin.countryName(), origin.point(), new Origin.Preferences(
        journey.joinStopId(), journey.leaveStopId(), journey.arrivalMode(), journey.departureMode()));
  }

  private static FieldRequirement requirement(String code) {
    return BundleCodes.of(FieldRequirement.class, code);
  }
}

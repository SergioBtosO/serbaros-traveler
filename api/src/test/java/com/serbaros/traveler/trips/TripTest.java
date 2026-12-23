package com.serbaros.traveler.trips;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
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
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;

class TripTest {

  private static final Instant NOW = Instant.parse("2026-12-23T10:00:00Z");
  private static final UUID ANA = UUID.randomUUID();
  private static final UUID BEA = UUID.randomUUID();
  private static final UUID CAI = UUID.randomUUID();

  private static TripDefinition definition(Currency currency, int max) {
    return new TripDefinition("  Viaje ", LocalDate.of(2027, 4, 10), null, 1, max, currency);
  }

  private static Member person(UUID id) {
    return new Member(id, "Alguien", MemberRole.TRAVELER, Member.Status.CONFIRMED, "#123456", Residence.NONE,
        Itinerary.EMPTY);
  }

  private static Trip trip(UUID... people) {
    Trip trip = Trip.create(UUID.randomUUID(), definition(Currency.EUR, 2), null, NOW);
    for (UUID id : people) {
      trip = trip.add(person(id));
    }
    return trip;
  }

  private static void fails(ProblemCode code, ThrowingCallable work) {
    assertThatThrownBy(work).isInstanceOf(ProblemException.class).hasMessage(code.name());
  }

  @Test
  void aDefinitionNeedsDatesAndSizesInOrder() {
    assertThat(definition(Currency.EUR, 2).title()).isEqualTo("Viaje");
    fails(ProblemCode.TRIP_DEFINITION_INVALID, () -> Trip.create(ANA, definition(Currency.EUR, 0), null, NOW));
    fails(ProblemCode.TRIP_DEFINITION_INVALID, () -> trip().redefine(new TripDefinition("V", LocalDate.of(2027, 4, 10),
        LocalDate.of(2027, 4, 9), 1, 2, Currency.EUR)));
  }

  @Test
  void theMaximumGrowsOnlyWithNewPeople() {
    assertThat(trip(ANA, BEA).definition().membersMax()).isEqualTo(2);
    Trip three = trip(ANA, BEA, CAI);
    assertThat(three.definition().membersMax()).isEqualTo(3);
    assertThat(three.redefine(definition(Currency.EUR, 2)).trip().definition().membersMax()).isEqualTo(2);
    Trip smaller = three.setStatus(CAI, Member.Status.INACTIVE).redefine(definition(Currency.EUR, 2)).trip();
    assertThat(smaller.setStatus(CAI, Member.Status.PENDING).definition().membersMax()).isEqualTo(3);
  }

  @Test
  void ninetyNineActivePeopleAtMostAndFiveHundredInAll() {
    Trip full = trip();
    for (int count = 0; count < 99; count++) {
      full = full.add(person(UUID.randomUUID()));
    }
    Trip trip = full;
    fails(ProblemCode.TRIP_MEMBERS_LIMIT, () -> trip.add(person(ANA)));
    UUID first = trip.members().getFirst().id();
    Trip withRoom = trip.setStatus(first, Member.Status.INACTIVE).add(person(ANA));
    fails(ProblemCode.TRIP_MEMBERS_LIMIT, () -> withRoom.setStatus(first, Member.Status.CONFIRMED));

    List<Member> people = new ArrayList<>();
    for (int count = 0; count < 500; count++) {
      people.add(new Member(UUID.randomUUID(), "X", MemberRole.GUEST, Member.Status.INACTIVE, "#123456",
          Residence.NONE, Itinerary.EMPTY));
    }
    Trip crowded = new Trip(ANA, 1, definition(Currency.EUR, 2), null, null, MemberFields.NONE_REQUIRED, people,
        List.of(), List.of(), NOW, NOW);
    fails(ProblemCode.TRIP_MEMBERS_LIMIT, () -> crowded.add(person(BEA)));
  }

  @Test
  void theGoalFollowsTheBaseCurrencyIfItWasInIt() {
    var goal = new BudgetGoal(BudgetGoal.Scope.GROUP, new Money(60_000, Currency.EUR));
    var changed = trip().withGoal(goal).redefine(definition(Currency.USD, 2));
    assertThat(changed.trip().budgetGoal())
        .isEqualTo(new BudgetGoal(BudgetGoal.Scope.GROUP, new Money(64_800, Currency.USD)));
    assertThat(changed.conversion().from()).isEqualTo(goal.amount());
    assertThat(changed.conversion().ratesVersion()).isEqualTo("legacy-2026-11");

    var other = trip().withGoal(new BudgetGoal(BudgetGoal.Scope.GROUP, new Money(500, Currency.JPY)))
        .redefine(definition(Currency.USD, 2));
    assertThat(other.conversion()).isNull();
    assertThat(other.trip().budgetGoal().amount()).isEqualTo(new Money(500, Currency.JPY));

    Trip pesos = Trip.create(ANA, definition(Currency.COP, 2),
        new BudgetGoal(BudgetGoal.Scope.GROUP, new Money(100, Currency.COP)), NOW);
    var nothing = pesos.redefine(definition(Currency.EUR, 2));
    assertThat(nothing.trip().budgetGoal()).isNull();
    assertThat(nothing.conversion().to()).isEqualTo(new Money(0, Currency.EUR));

    Trip huge = trip().withGoal(new BudgetGoal(BudgetGoal.Scope.GROUP, new Money(Money.MAX, Currency.EUR)));
    fails(ProblemCode.TRIP_DEFINITION_INVALID, () -> huge.redefine(definition(Currency.COP, 2)));
  }

  @Test
  void groupsWithTheSamePeopleMerge() {
    UUID couple = UUID.randomUUID();
    UUID room = UUID.randomUUID();
    Trip trip = trip(ANA, BEA, CAI)
        .save(new Group(couple, "Pareja", List.of(Group.Type.COUPLE), List.of(ANA, BEA))).trip();
    var merged = trip.save(new Group(room, "Doble", List.of(Group.Type.ROOM), List.of(BEA, ANA)));
    assertThat(merged.merged()).isTrue();
    assertThat(merged.groupId()).isEqualTo(couple);
    assertThat(merged.trip().groups()).containsExactly(
        new Group(couple, "Pareja", List.of(Group.Type.COUPLE, Group.Type.ROOM), List.of(ANA, BEA)));
    assertThat(new Group(room, "Todos", List.of(), List.of(ANA)).types()).containsExactly(Group.Type.GROUP);
    fails(ProblemCode.REFERENCE_INVALID,
        () -> trip.save(new Group(room, "Otro", List.of(), List.of(UUID.randomUUID()))));

    // Al irse Cai, un grupo queda igual que otro y el suyo, vacío.
    Trip three = trip.save(new Group(room, "Tres", List.of(Group.Type.FAMILY), List.of(ANA, BEA, CAI))).trip()
        .save(new Group(UUID.randomUUID(), "Cai", List.of(), List.of(CAI))).trip();
    assertThat(three.remove(CAI).groups()).containsExactly(
        new Group(couple, "Pareja", List.of(Group.Type.COUPLE, Group.Type.FAMILY), List.of(ANA, BEA)));
  }

  @Test
  void originsDoNotRepeatAndLeaveNobodyBehind() {
    Origin madrid = new Origin(UUID.randomUUID(), "Madrid", "España", null, Origin.Preferences.EMPTY);
    Trip trip = trip(ANA, BEA, CAI).add(madrid);
    fails(ProblemCode.ORIGIN_DUPLICATED, () -> trip.add(
        new Origin(UUID.randomUUID(), "  MÁDRID ", "", null, Origin.Preferences.EMPTY)));
    Trip settled = trip.setResidents(Residence.origin(madrid.id()), List.of(ANA, BEA))
        .setResidents(Residence.origin(madrid.id()), List.of(BEA, CAI));
    assertThat(settled.members()).extracting(member -> member.livesIn().originId())
        .containsExactly(null, madrid.id(), madrid.id());
    assertThat(settled.removeOrigin(madrid.id()).members()).extracting(Member::livesIn)
        .containsOnly(Residence.NONE);
    fails(ProblemCode.REFERENCE_INVALID,
        () -> trip.setResidents(Residence.origin(UUID.randomUUID()), List.of(ANA)));
  }

  @Test
  void onlyChangedStopReferencesAreChecked() {
    UUID gone = UUID.randomUUID();
    UUID added = UUID.randomUUID();
    Trip before = trip(ANA).update(ANA, "Ana", MemberRole.TRAVELER, "#123456", Residence.NONE,
        new Itinerary(gone, null, null, null, ""));
    Trip after = before.update(ANA, "Ana", MemberRole.GUEST, "#123456", Residence.NONE,
        new Itinerary(gone, added, null, null, ""));
    assertThat(after.newStopReferences(before)).containsExactly(added);
    assertThat(before.newStopReferences(trip(ANA))).containsExactly(gone);
  }

  @Test
  void requiredFieldsAreCheckedAndBlanksAreNothing() {
    var fields = new MemberFields(FieldRequirement.OPTIONAL, FieldRequirement.REQUIRED, FieldRequirement.OPTIONAL,
        FieldRequirement.OPTIONAL, FieldRequirement.OPTIONAL, FieldRequirement.OPTIONAL);
    fails(ProblemCode.MEMBER_FIELD_REQUIRED, () -> fields.check(new PersonalData(null, "  ", "A", null, null, null)));
    var data = new PersonalData(null, " X-1 ", null, null, null, null);
    fields.check(data);
    assertThat(data.document()).isEqualTo("X-1");
    assertThat(data.toString()).doesNotContain("X-1");
  }

  @Test
  void amountsAreWrittenLikeInTheApp() {
    assertThat(List.of(new Money(120_200, Currency.EUR), new Money(11_613, Currency.USD), new Money(150, Currency.COP),
        new Money(50, Currency.COP), new Money(1_650_000, Currency.JPY), new Money(8_550, Currency.GBP)))
        .extracting(money -> money.display().replace('\u00a0', ' '))
        .containsExactly("1.202,00 €", "116,13 US$", "2 COP", "0 COP", "16.500 JPY", "85,50 GBP");
  }
}

package com.serbaros.traveler.bookings;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.serbaros.traveler.bookings.domain.BookingCategory;
import com.serbaros.traveler.bookings.domain.BookingDetails;
import com.serbaros.traveler.bookings.domain.BookingDirection;
import com.serbaros.traveler.bookings.domain.BookingItem;
import com.serbaros.traveler.bookings.domain.BookingStatus;
import com.serbaros.traveler.bookings.domain.Participants;
import com.serbaros.traveler.bookings.domain.Payer;
import com.serbaros.traveler.bookings.domain.People;
import com.serbaros.traveler.bookings.domain.RouteSync;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.ExpenseSplit;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.RateFraction;
import com.serbaros.traveler.shared.domain.RateTable;
import com.serbaros.traveler.shared.domain.TransportMode;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;

class BookingItemTest {

  private static final Instant NOW = Instant.parse("2026-12-23T10:00:00Z");
  private static final UUID ANA = UUID.randomUUID();
  private static final UUID BEA = UUID.randomUUID();
  private static final UUID GONE = UUID.randomUUID();
  private static final UUID ROME = UUID.randomUUID();
  private static final UUID MILAN = UUID.randomUUID();
  private static final RateTable TRIP = new RateTable("trip-3", Map.of(Currency.USD, RateFraction.parse("125/100")));

  /** Bea solo está en Milán. */
  private static final People PEOPLE = new People(List.of(new People.Person(ANA, true, true, null, null),
      new People.Person(BEA, true, true, MILAN, null), new People.Person(GONE, false, false, null, null)), 2,
      List.of(ROME, MILAN));

  private static BookingDetails details(BookingStatus status, long dollars, Payer payer, Participants.Mode mode,
      List<UUID> people) {
    return new BookingDetails(BookingCategory.LODGING, BookingDirection.EXPENSE, "Hotel", status,
        new Money(dollars * 100, Currency.USD), payer, new Participants(mode, people), ExpenseSplit.EQUAL, null, null,
        "", "", null, "");
  }

  private static BookingDetails automatic(BookingStatus status, long dollars) {
    return details(status, dollars, Payer.member(ANA), Participants.Mode.AUTO, List.of());
  }

  /** Como la dejaría la sincronización: sin tasa. */
  private static BookingItem generated(BookingStatus status) {
    return new BookingItem(UUID.randomUUID(), 1, automatic(status, 100), ROME, "lodging_" + ROME,
        new BookingItem.Source(BookingItem.Source.Kind.LODGING, UUID.randomUUID(), ROME, null), false, null, null, "",
        NOW);
  }

  private static void assertProblem(ProblemCode code, ThrowingCallable work) {
    assertThatThrownBy(work).isInstanceOfSatisfying(
        ProblemException.class, problem -> assertThat(problem.code()).isEqualTo(code));
  }

  @Test
  void aNewItemIsSealedWithTheRateOfTheTrip() {
    BookingItem item = BookingItem.create(
        UUID.randomUUID(), automatic(BookingStatus.PENDING, 100), null, null, PEOPLE, TRIP, NOW);
    assertThat(item.appliedRate().tableVersion()).isEqualTo("trip-3");
    assertThat(item.appliedRate().rate()).hasToString("100/125");
  }

  @Test
  void aPlannedItemWithoutRateGetsTheOneOfTheTripWhenItBecomesActual() {
    BookingItem planned = generated(BookingStatus.PENDING);
    assertThat(planned.with(BookingStatus.RESERVED, PEOPLE, TRIP).appliedRate().tableVersion()).isEqualTo("trip-3");
    assertThat(planned.edit(automatic(BookingStatus.PAID, 100), PEOPLE, TRIP).appliedRate().tableVersion())
        .isEqualTo("trip-3");
    // Sigue prevista: sin tasa, se calcula con las actuales.
    BookingDetails unpaid = details(BookingStatus.RESERVED, 100, Payer.NONE, Participants.Mode.AUTO, List.of());
    assertThat(planned.edit(unpaid, PEOPLE, TRIP).appliedRate()).isNull();
  }

  @Test
  void anActualItemWithoutRateKeepsTheReferenceTable() {
    BookingItem actual = generated(BookingStatus.RESERVED);
    assertThat(actual.with(BookingStatus.PAID, PEOPLE, TRIP).appliedRate().tableVersion())
        .isEqualTo("legacy-2026-11");
    assertThat(actual.with(BookingStatus.PENDING, PEOPLE, TRIP).appliedRate().tableVersion())
        .isEqualTo("legacy-2026-11");
  }

  @Test
  void theRateOnlyChangesWithTheCost() {
    BookingItem item = generated(BookingStatus.PENDING).with(BookingStatus.RESERVED, PEOPLE, TRIP);
    var later = new RateTable("trip-4", Map.of(Currency.USD, RateFraction.parse("2/1")));
    assertThat(item.with(BookingStatus.PAID, PEOPLE, later).appliedRate()).isEqualTo(item.appliedRate());
    assertThat(item.edit(automatic(BookingStatus.RESERVED, 101), PEOPLE, later).appliedRate().tableVersion())
        .isEqualTo("trip-4");
  }

  @Test
  void theSplitIsFrozenWithWhoIsThereWhenItBecomesActual() {
    BookingItem reserved = generated(BookingStatus.PENDING).with(BookingStatus.RESERVED, PEOPLE, TRIP);
    assertThat(reserved.details().participants()).isEqualTo(new Participants(Participants.Mode.AUTO, List.of(ANA)));
    // Escrita a mano no mira la ruta: todos los activos.
    BookingItem written = BookingItem.create(UUID.randomUUID(), automatic(BookingStatus.RESERVED, 100), null,
        "lodging_" + ROME, PEOPLE, TRIP, NOW);
    assertThat(written.details().participants().memberIds()).containsExactly(ANA, BEA);
  }

  @Test
  void onlyChangesInMoneyOrSplitDetachItFromTheRoute() {
    BookingItem item = generated(BookingStatus.PENDING);
    var renamed = new BookingDetails(BookingCategory.OTHER, BookingDirection.EXPENSE, " Mi \n hotel ",
        BookingStatus.PENDING, item.details().cost(), item.details().payer(), item.details().participants(),
        ExpenseSplit.EQUAL, null, null, "", "", null, " a\nb ");
    assertThat(item.edit(renamed, PEOPLE, TRIP).manuallyEdited()).isFalse();
    assertThat(item.edit(renamed, PEOPLE, TRIP).details().title()).isEqualTo("Mi hotel");
    assertThat(item.edit(renamed, PEOPLE, TRIP).details().notes()).isEqualTo("a\nb");
    assertThat(item.edit(automatic(BookingStatus.PENDING, 90), PEOPLE, TRIP).manuallyEdited()).isTrue();
    assertThat(item.edit(details(BookingStatus.PENDING, 100, Payer.member(ANA), Participants.Mode.MANUAL,
        List.of(ANA)), PEOPLE, TRIP).manuallyEdited()).isTrue();
  }

  @Test
  void whoLeftKeepsWhatTheyHadButNothingNew() {
    var byGone = details(BookingStatus.RESERVED, 100, Payer.member(GONE), Participants.Mode.MANUAL, List.of(ANA));
    var withGone = details(BookingStatus.RESERVED, 100, Payer.member(ANA), Participants.Mode.MANUAL, List.of(ANA, GONE));
    assertProblem(ProblemCode.BOOKING_PAYER_INACTIVE, () -> create(byGone));
    assertProblem(ProblemCode.BOOKING_PARTICIPANT_INACTIVE, () -> create(withGone));
    assertProblem(ProblemCode.REFERENCE_INVALID, () -> create(
        details(BookingStatus.PENDING, 1, Payer.member(UUID.randomUUID()), Participants.Mode.AUTO, List.of())));
    var before = new BookingItem(UUID.randomUUID(), 1, details(BookingStatus.RESERVED, 100, Payer.member(GONE),
        Participants.Mode.MANUAL, List.of(GONE)), null, null, null, false, null, null, "", NOW);
    assertThat(before.edit(details(BookingStatus.PAID, 50, Payer.member(GONE), Participants.Mode.MANUAL,
        List.of(ANA, GONE)), PEOPLE, TRIP).details().payer().memberId()).isEqualTo(GONE);
  }

  private static BookingItem create(BookingDetails details) {
    return BookingItem.create(UUID.randomUUID(), details, null, null, PEOPLE, TRIP, NOW);
  }

  @Test
  void anUnevenSplitIsAlwaysManualAndMustAddUp() {
    var split = new ExpenseSplit(ExpenseSplit.Kind.EXACT,
        List.of(new ExpenseSplit.Entry(ANA, 6000), new ExpenseSplit.Entry(BEA, 4000)));
    var details = new BookingDetails(BookingCategory.FOOD, BookingDirection.EXPENSE, "Cena", BookingStatus.PAID,
        new Money(10000, Currency.EUR), Payer.FUND, new Participants(Participants.Mode.AUTO, List.of(BEA, ANA)), split,
        null, null, "", "", null, "");
    assertThat(create(details).details().participants().mode()).isEqualTo(Participants.Mode.MANUAL);
    var other = new BookingDetails(BookingCategory.FOOD, BookingDirection.EXPENSE, "Cena", BookingStatus.PAID,
        new Money(10001, Currency.EUR), Payer.FUND, details.participants(), split, null, null, "", "", null, "");
    assertProblem(ProblemCode.BOOKING_SPLIT_INVALID, () -> create(other));
  }

  @Test
  void aLongPlaceNameStillGivesATitleThatTheSyncRecognizes() {
    String name = "🏝".repeat(200);
    var route = new RouteSync.Route(UUID.randomUUID(), List.of(
        new RouteSync.Stop(ROME, name, 3650, TransportMode.PLANE, new Money(Money.MAX, Currency.COP), null),
        new RouteSync.Stop(MILAN, name, 0, TransportMode.CAR, new Money(0, Currency.COP), new Money(5, Currency.COP))));
    RouteSync first = RouteSync.of(route, PEOPLE, List.of(), true, UUID::randomUUID, NOW);
    assertThat(first.added()).hasSize(2).allSatisfy(item -> {
      String title = item.details().title();
      assertThat(title.codePointCount(0, title.length())).isLessThanOrEqualTo(120);
      assertThat(item.details().cost().amountMinor()).isLessThanOrEqualTo(Money.MAX);
    });
    var shorter = new RouteSync.Route(route.id(), route.stops().stream().map(stop ->
        new RouteSync.Stop(stop.id(), "Roma", stop.nights(), stop.transport(), stop.lodging(), stop.leg())).toList());
    assertThat(RouteSync.of(shorter, PEOPLE, first.added(), false, UUID::randomUUID, NOW).recalculated())
        .extracting(item -> item.details().title())
        .containsExactly("Alojamiento en Roma (3650 noches)", "Automóvil: Roma → Roma");
  }
}

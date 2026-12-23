package com.serbaros.traveler.planning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.serbaros.traveler.planning.domain.CustomRates;
import com.serbaros.traveler.planning.domain.PaintStyle;
import com.serbaros.traveler.planning.domain.PaintedCountry;
import com.serbaros.traveler.planning.domain.Place;
import com.serbaros.traveler.planning.domain.Route;
import com.serbaros.traveler.planning.domain.Stop;
import com.serbaros.traveler.planning.domain.TripPlan;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.GeoPoint;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.TransportMode;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;

class TripPlanTest {

  private static final Instant NOW = Instant.parse("2026-12-23T10:00:00Z");
  private static final UUID ROUTE = UUID.randomUUID();
  private static final UUID SEVILLE = UUID.randomUUID();
  private static final UUID GRANADA = UUID.randomUUID();
  private static final UUID ROME = UUID.randomUUID();
  private static final PaintStyle BRUSH = new PaintStyle("#10b981", PaintStyle.Category.VISITED);

  private static Place place(String name, double lat, double lon) {
    return new Place(name, "Spain", "España", "Spain", new GeoPoint(lat, lon));
  }

  private static TripPlan plan() {
    return TripPlan.create(UUID.randomUUID(), ROUTE, Currency.EUR, NOW)
        .addStop(ROUTE, SEVILLE, place("Sevilla", 37.3891, -5.9845), 2, null, BRUSH)
        .addStop(ROUTE, GRANADA, place("Granada", 37.1773, -3.5986), 3, null, BRUSH)
        .addStop(ROUTE, ROME, place("Roma", 41.9028, 12.4964), 1, null, BRUSH);
  }

  private static void fails(ProblemCode code, ThrowingCallable work) {
    assertThatThrownBy(work).isInstanceOf(ProblemException.class).hasMessage(code.name());
  }

  private static List<UUID> stops(TripPlan plan) {
    return plan.route(ROUTE).orElseThrow().stops().stream().map(Stop::id).toList();
  }

  @Test
  void transportIsSuggestedByDistance() {
    assertThat(plan().routes().getFirst().stops()).extracting(Stop::transportFromPrev)
        .containsExactly(TransportMode.PLANE, TransportMode.TRAIN, TransportMode.PLANE);
    assertThat(Stop.suggestedTransport(new GeoPoint(0, 0), new GeoPoint(0, 0.5))).isEqualTo(TransportMode.CAR);
    assertThat(new GeoPoint(40.4168, -3.7038).kmTo(new GeoPoint(41.3874, 2.1686))).isBetween(504.0, 507.0);
  }

  @Test
  void stopsMoveAndLeave() {
    assertThat(stops(plan().moveStop(ROUTE, ROME, 0))).containsExactly(ROME, SEVILLE, GRANADA);
    assertThat(stops(plan().moveStop(ROUTE, SEVILLE, 2))).containsExactly(GRANADA, ROME, SEVILLE);
    fails(ProblemCode.STOP_INDEX_OUT_OF_RANGE, () -> plan().moveStop(ROUTE, SEVILLE, 3));
    assertThat(stops(plan().removeStop(ROUTE, GRANADA))).containsExactly(SEVILLE, ROME);
    fails(ProblemCode.RESOURCE_NOT_FOUND, () -> plan().removeStop(ROUTE, UUID.randomUUID()));
  }

  @Test
  void aNewTransportForgetsTheOldRateAndReconnects() {
    TripPlan plan = plan().setRate(ROUTE, ROME, CustomRates.Kind.LEG, new Money(5_000, Currency.EUR))
        .setRate(ROUTE, ROME, CustomRates.Kind.FOOD, new Money(900, Currency.EUR)).connectLeg(ROUTE, ROME, false)
        .setTransport(ROUTE, ROME, TransportMode.SHIP);
    Stop rome = plan.stop(ROME).orElseThrow();
    assertThat(rome.connectedFromPrev()).isTrue();
    assertThat(rome.customRates()).isEqualTo(new CustomRates(null, new Money(900, Currency.EUR), null));
    fails(ProblemCode.STOP_HAS_NO_LEG, () -> plan.connectLeg(ROUTE, SEVILLE, false));
    assertThat(plan.resetRates(ROUTE).stop(ROME).orElseThrow().customRates()).isEqualTo(CustomRates.NONE);
  }

  @Test
  void freeStaysAreAZeroRate() {
    TripPlan free = plan().setFreeStays(ROUTE, List.of(SEVILLE, ROME), true);
    assertThat(free.routes().getFirst().stops()).extracting(Stop::freeStay).containsExactly(true, false, true);
    TripPlan paid = free.setRate(ROUTE, GRANADA, CustomRates.Kind.LODGING, new Money(8_000, Currency.EUR))
        .setFreeStays(ROUTE, List.of(SEVILLE, GRANADA), false);
    assertThat(paid.stop(SEVILLE).orElseThrow().customRates().lodging()).isNull();
    assertThat(paid.stop(GRANADA).orElseThrow().customRates().lodging()).isEqualTo(new Money(8_000, Currency.EUR));
    fails(ProblemCode.REFERENCE_INVALID, () -> plan().setFreeStays(ROUTE, List.of(UUID.randomUUID()), true));
  }

  @Test
  void threeRoutesAtMostAndOneAtLeast() {
    UUID copy = UUID.randomUUID();
    UUID third = UUID.randomUUID();
    TripPlan plan = plan().copyRoute(ROUTE, copy, null, NOW, UUID::randomUUID).addRoute(third, null, NOW);
    assertThat(plan.routes()).extracting(Route::name).containsExactly("Ruta 1", "Ruta 1 (copia)", "Ruta 2");
    assertThat(plan.routes().get(1).stops()).extracting(stop -> stop.place().name())
        .containsExactly("Sevilla", "Granada", "Roma");
    assertThat(plan.routes().stream().flatMap(route -> route.stops().stream()).map(Stop::id)).doesNotHaveDuplicates();
    fails(ProblemCode.ROUTE_LIMIT_REACHED, () -> plan.addRoute(UUID.randomUUID(), null, NOW));

    TripPlan withoutAgenda = plan.deleteRoute(ROUTE);
    assertThat(withoutAgenda.agendaRouteId()).isEqualTo(copy);
    assertThat(plan.deleteRoute(copy).agendaRouteId()).isEqualTo(ROUTE);
    fails(ProblemCode.ROUTE_LAST_CANNOT_BE_DELETED, () -> plan().deleteRoute(ROUTE));
    fails(ProblemCode.REFERENCE_INVALID, () -> plan().setAgendaRoute(third));
    String longName = "x".repeat(40);
    assertThat(plan().renameRoute(ROUTE, longName).copyRoute(ROUTE, copy, null, NOW, UUID::randomUUID).routes()
        .getLast().name()).hasSize(40).startsWith(longName.substring(0, 39));
  }

  @Test
  void collectionsHaveALimit() {
    TripPlan plan = TripPlan.create(UUID.randomUUID(), ROUTE, Currency.EUR, NOW);
    for (int count = 0; count < 100; count++) {
      plan = plan.addStop(ROUTE, UUID.randomUUID(), place("Lugar", 1, 1), 1, null, BRUSH);
    }
    for (int count = 0; count < 300; count++) {
      plan = plan.paint(new PaintedCountry("país " + count, "", "", BRUSH));
    }
    TripPlan full = plan;
    fails(ProblemCode.COLLECTION_LIMIT_REACHED,
        () -> full.addStop(ROUTE, UUID.randomUUID(), place("Otro", 1, 1), 1, null, BRUSH));
    fails(ProblemCode.COLLECTION_LIMIT_REACHED, () -> full.toggle(new PaintedCountry("otro", "", "", BRUSH)));
  }

  @Test
  void countriesArePaintedRecoloredAndUnpainted() {
    var spain = new PaintedCountry("Spain", "España", "Spain", BRUSH);
    var red = new PaintedCountry("Spain", "España", "Spain", new PaintStyle("#FF0000", PaintStyle.Category.LIVED));
    var painted = plan().toggle(spain);
    assertThat(painted.outcome()).isEqualTo(TripPlan.CountryOutcome.PAINTED);
    assertThat(painted.plan().paint(red)).isEqualTo(painted.plan());
    var recolored = painted.plan().toggle(red);
    assertThat(recolored.outcome()).isEqualTo(TripPlan.CountryOutcome.RECOLORED);
    var gone = recolored.plan().toggle(
        new PaintedCountry("Spain", "", "", new PaintStyle("#ff0000", PaintStyle.Category.VISITED)));
    assertThat(gone.outcome()).isEqualTo(TripPlan.CountryOutcome.UNPAINTED);
    assertThat(gone.plan().paintedCountries()).isEmpty();
    TripPlan cleared = recolored.plan().clearMap(ROUTE);
    assertThat(cleared.paintedCountries()).isEmpty();
    assertThat(stops(cleared)).isEmpty();
  }
}

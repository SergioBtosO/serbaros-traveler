package com.serbaros.traveler.bookings;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.bookings.domain.BookingDetails;
import com.serbaros.traveler.bookings.domain.BookingItem;
import com.serbaros.traveler.bookings.domain.BookingStatus;
import com.serbaros.traveler.bookings.domain.People;
import com.serbaros.traveler.bookings.domain.RouteSync;
import com.serbaros.traveler.finance.domain.Expense;
import com.serbaros.traveler.finance.domain.Settlement;
import com.serbaros.traveler.planning.domain.BudgetSettings;
import com.serbaros.traveler.planning.domain.CostEstimate;
import com.serbaros.traveler.planning.domain.CustomRates;
import com.serbaros.traveler.planning.domain.Place;
import com.serbaros.traveler.planning.domain.Stop;
import com.serbaros.traveler.shared.domain.Codes;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.ExpenseSplit;
import com.serbaros.traveler.shared.domain.GeoPoint;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.RateTable;
import com.serbaros.traveler.shared.domain.TransportMode;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * La estimación por persona y la sincronización con la ruta, con los casos de {@code docs/testing}. Los esperados
 * salen del código de la Beta: si uno no cuadra, no se cambia el caso.
 */
class RouteSyncCasesTest {

  private static final Instant NOW = Instant.parse("2026-12-23T10:00:00Z");

  static List<JsonNode> cases() throws Exception {
    List<JsonNode> cases = new ArrayList<>();
    JsonMapper.shared().readTree(Files.readString(Path.of("../docs/testing/casos-reservas-S10.json"))).get("cases")
        .forEach(cases::add);
    assertThat(cases).hasSizeGreaterThanOrEqualTo(60);
    return cases;
  }

  @ParameterizedTest(name = "caso {index}")
  @MethodSource("cases")
  void sameAsTheBeta(JsonNode shared) {
    RouteSync first = RouteSync.of(
        route(shared.get("first")), people(shared.get("first")), List.of(), true, UUID::randomUUID, NOW);
    assertThat(shown(first.added())).isEqualTo(list(shared.get("added")));

    List<BookingItem> existing = new ArrayList<>();
    for (int index = 0; index < first.added().size(); index++) {
      change(first.added().get(index), shared.get("changes").get(index)).ifPresent(existing::add);
    }
    JsonNode expected = shared.get("again");
    RouteSync again = RouteSync.of(route(shared.get("second")), people(shared.get("second")), existing,
        shared.get("addMissing").asBoolean(), UUID::randomUUID, NOW);
    assertThat(shown(again.added())).isEqualTo(list(expected.get("added")));
    assertThat(shown(again.recalculated())).isEqualTo(list(expected.get("recalculated")));
    assertThat(again.removed().stream().map(BookingItem::sourceKey).toList())
        .isEqualTo(list(expected.get("removed")).stream().map(JsonNode::asString).toList());

    // Repetirla sobre el resultado no cambia nada.
    Map<UUID, BookingItem> after = new LinkedHashMap<>();
    existing.forEach(item -> after.put(item.id(), item));
    again.removed().forEach(item -> after.remove(item.id()));
    again.recalculated().forEach(item -> after.put(item.id(), item));
    again.added().forEach(item -> after.put(item.id(), item));
    assertThat(RouteSync.of(route(shared.get("second")), people(shared.get("second")), List.copyOf(after.values()),
        shared.get("addMissing").asBoolean(), UUID::randomUUID, NOW).isEmpty()).isTrue();
  }

  /** PER-01, RES-02 y PRS-01 de S00: a quién se le genera cada partida, por cuánto y qué debe cada uno. */
  @Test
  void theApprovedCasesOfTheRoute() throws Exception {
    Map<String, JsonNode> cases = new HashMap<>();
    JsonMapper.shared().readTree(Files.readString(Path.of("../docs/testing/casos-financieros-S00.json"))).get("cases")
        .forEach(node -> cases.put(node.get("id").asString(), node));

    JsonNode sizes = cases.get("PER-01");
    for (String scenario : List.of("a", "b", "c")) {
      assertThat(approved(sizes.get("input").get("route"), sizes.get("input").get("scenarios").get(scenario),
          Currency.EUR)).singleElement().returns(
              cents(sizes.get("v1Expected").get(scenario).get("groupEstimate")), item -> item.details().cost().amountMinor());
    }
    JsonNode pending = cases.get("RES-02");
    for (Currency currency : List.of(Currency.EUR, Currency.USD)) {
      List<BookingItem> items = approved(
          pending.get("input").get("route"), pending.get("input").get("travelers"), currency);
      JsonNode expected = pending.get("v1Expected").get(currency.name());
      assertThat(items).singleElement().satisfies(item -> {
        assertThat(item.details().cost()).isEqualTo(new Money(cents(expected.get("itemCost")), currency));
        assertThat(item.details().participants().memberIds())
            .isEqualTo(list(expected.get("participants")).stream().map(RouteSyncCasesTest::named).toList());
      });
      assertNets(items, pending.get("input").get("travelers"), expected.get("net"));
    }
    JsonNode partial = cases.get("PRS-01");
    List<BookingItem> items = approved(
        partial.get("input").get("route"), partial.get("input").get("travelers"), Currency.EUR);
    Map<String, List<Object>> generated = new HashMap<>();
    items.forEach(item -> generated.put(item.sourceKey(), List.of(
        item.details().cost().amountMinor(), item.details().participants().memberIds())));
    Map<String, List<Object>> expected = new HashMap<>();
    partial.get("legacy").get("generatedItems").forEach(node -> {
      String[] parts = node.get("sourceId").asString().split("_");
      expected.put(parts[0] + "_" + Stream.of(parts).skip(1).map(stop -> named(stop).toString())
          .collect(Collectors.joining("_")), List.of(cents(node.get("cost")),
          list(node.get("participants")).stream().map(RouteSyncCasesTest::named).toList()));
    });
    assertThat(generated).isEqualTo(expected);
    assertNets(items, partial.get("input").get("travelers"), partial.get("v1Expected").get("net"));
  }

  private static List<BookingItem> approved(JsonNode route, JsonNode travelers, Currency currency) {
    var budget = new BudgetSettings(BudgetSettings.Tier.MID, currency);
    Map<String, UUID> stopByCity = new HashMap<>();
    List<RouteSync.Stop> stops = new ArrayList<>();
    Stop previous = null;
    for (JsonNode node : route) {
      Money leg = node.has("customLegCostEur") ? new Money(cents(node.get("customLegCostEur")), Currency.EUR) : null;
      var stop = new Stop(named(node.get("id")), new Place(node.get("name").asString(), null, "País Sintético",
          "Synthetic", new GeoPoint(0, 0)), node.get("nights").asInt(), TransportMode.TRAIN, leg != null,
          new CustomRates(new Money(cents(node.get("customLodgingCostEur")), Currency.EUR), null, leg), null);
      stops.add(new RouteSync.Stop(stop.id(), stop.place().name(), stop.nights(), stop.transportFromPrev(),
          CostEstimate.lodging(stop, budget), CostEstimate.leg(previous, stop, budget)));
      stopByCity.put(stop.place().name(), stop.id());
      previous = stop;
    }
    List<People.Person> people = list(travelers).stream().map(node -> new People.Person(named(node.get("id")), true,
        node.get("status").asString().equals("confirmed"), stopByCity.get(node.path("joinCity").asString("")),
        stopByCity.get(node.path("leaveCity").asString("")))).toList();
    return RouteSync.of(new RouteSync.Route(UUID.randomUUID(), stops),
        new People(people, 2, stops.stream().map(RouteSync.Stop::id).toList()), List.of(), true, UUID::randomUUID,
        NOW).added();
  }

  /** Los saldos cuando se pagan todas. */
  private static void assertNets(List<BookingItem> items, JsonNode travelers, JsonNode nets) {
    List<UUID> members = list(travelers).stream().map(node -> named(node.get("id"))).toList();
    var expenses = items.stream().map(item -> new Expense("other", true, false,
        Expense.eurMinor(item.details().cost(), null, true, RateTable.LEGACY), item.details().payer().memberId(), false,
        item.details().participants().memberIds(), ExpenseSplit.EQUAL)).toList();
    var balances = Settlement.of(members, expenses, List.of(), Map.of()).balances();
    assertThat(balances).hasSize(nets.size());
    nets.properties().forEach(net -> assertThat(balances)
        .filteredOn(balance -> balance.memberId().equals(named(net.getKey()))).singleElement()
        .returns(cents(net.getValue()), Settlement.Balance::net));
  }

  private static UUID named(JsonNode name) {
    return named(name.asString());
  }

  private static UUID named(String name) {
    return UUID.nameUUIDFromBytes(name.getBytes(StandardCharsets.UTF_8));
  }

  private static long cents(JsonNode amount) {
    return new BigDecimal(amount.asString().split(" ")[0]).movePointRight(2).longValueExact();
  }

  private static Optional<BookingItem> change(BookingItem item, JsonNode change) {
    if (change.has("deleted")) {
      return Optional.empty();
    }
    var old = item.details();
    var details = new BookingDetails(old.category(), old.direction(),
        change.has("title") ? change.get("title").asString() : old.title(),
        change.has("status") ? BookingStatus.RESERVED : old.status(), old.cost(), old.payer(), old.participants(),
        old.split(), null, null, old.location(), "", null,
        change.has("notes") ? change.get("notes").asString() : old.notes());
    return Optional.of(new BookingItem(item.id(), 1, details, item.routeStopRef(), item.sourceKey(), item.source(),
        change.has("manuallyEdited"), null, change.has("receipt") ? UUID.randomUUID() : null, "", NOW));
  }

  private static RouteSync.Route route(JsonNode scenario) {
    var budget = new BudgetSettings(Codes.of(BudgetSettings.Tier.class, scenario.get("tier").asString()),
        Currency.valueOf(scenario.get("currency").asString()));
    List<RouteSync.Stop> stops = new ArrayList<>();
    Stop previous = null;
    for (JsonNode node : scenario.get("stops")) {
      var stop = new Stop(id(node.get("id")), new Place(node.get("name").asString(), null, node.get("es").asString(),
          node.get("en").asString(), new GeoPoint(node.get("lat").asDouble(), node.get("lon").asDouble())),
          node.get("nights").asInt(), Codes.of(TransportMode.class, node.get("mode").asString()),
          node.get("connected").asBoolean(), new CustomRates(money(node.get("lodging")), null, money(node.get("leg"))),
          null);
      stops.add(new RouteSync.Stop(stop.id(), stop.place().name(), stop.nights(), stop.transportFromPrev(),
          CostEstimate.lodging(stop, budget), CostEstimate.leg(previous, stop, budget)));
      previous = stop;
    }
    return new RouteSync.Route(UUID.randomUUID(), stops);
  }

  private static People people(JsonNode scenario) {
    JsonNode origin = scenario.get("origins").get(0).get("preferences");
    List<People.Person> members = new ArrayList<>();
    for (JsonNode node : scenario.get("members")) {
      boolean inherits = !node.get("origin").isNull();
      String status = node.get("status").asString();
      members.add(new People.Person(id(node.get("id")), !status.equals("inactive"), status.equals("confirmed"),
          id(node.get("join").isNull() && inherits ? origin.get("joinStopId") : node.get("join")),
          id(node.get("leave").isNull() && inherits ? origin.get("leaveStopId") : node.get("leave"))));
    }
    return new People(members, scenario.get("membersMin").asInt(),
        list(scenario.get("stops")).stream().map(stop -> id(stop.get("id"))).toList());
  }

  /** Con la forma de los casos compartidos. */
  private static List<JsonNode> shown(List<BookingItem> items) {
    return items.stream().map(item -> {
      Map<String, Object> shown = new LinkedHashMap<>();
      shown.put("key", item.sourceKey());
      shown.put("title", item.details().title());
      shown.put("cost", Map.of("amountMinor", item.details().cost().amountMinor(),
          "currency", item.details().cost().currency().name()));
      shown.put("location", item.details().location());
      shown.put("notes", item.details().notes());
      shown.put("participants", item.details().participants().memberIds().stream().map(UUID::toString).toList());
      shown.put("payer", item.details().payer().memberId() == null ? null : item.details().payer().memberId().toString());
      return JsonMapper.shared().readTree(JsonMapper.shared().writeValueAsString(shown));
    }).toList();
  }

  private static List<JsonNode> list(JsonNode nodes) {
    List<JsonNode> list = new ArrayList<>();
    nodes.forEach(list::add);
    return list;
  }

  private static UUID id(JsonNode node) {
    return node.isNull() ? null : UUID.fromString(node.asString());
  }

  private static Money money(JsonNode node) {
    return node.isNull() ? null
        : new Money(node.get("amountMinor").asLong(), Currency.valueOf(node.get("currency").asString()));
  }
}

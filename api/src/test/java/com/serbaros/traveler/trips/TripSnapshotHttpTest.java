package com.serbaros.traveler.trips;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.contract.Contract;
import com.serbaros.traveler.platform.ApiTestBase;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Varios viajes de una vez (TV2-024). */
class TripSnapshotHttpTest extends ApiTestBase {

  private static final String PATH = "/api/v1/trip-snapshots";
  private static final Map<String, String> PARTS = Map.of("trip", "", "plan", "/plan", "myState", "/my-state",
      "bookingGate", "/booking-gate", "bookingItems", "/booking-items?limit=200", "payments", "/payments?limit=200",
      "commonFund", "/common-fund", "exchangeRates", "/exchange-rates");

  private Person owner;
  private UUID ana;
  private UUID trip;

  @BeforeEach
  void newTrip() throws Exception {
    owner = person("Ana");
    ana = UUID.randomUUID();
    trip = createTrip(owner, ana);
  }

  private HttpResponse<String> read(Person person, Object... ids) throws Exception {
    return raw(person, "?ids=" + Stream.of(ids).map(Object::toString).collect(Collectors.joining(",")));
  }

  private HttpResponse<String> raw(Person person, String query) throws Exception {
    var response = send(as(person, PATH + query).GET());
    Contract.check("GET", PATH, response);
    return response;
  }

  private static List<String> ids(HttpResponse<String> response) {
    return body(response).get("items").valueStream().map(item -> item.get("trip").get("id").asString()).toList();
  }

  /** Con partidas, un pago, un aporte y tasas propias, y visto por cada rol. */
  @Test
  void everyPartIsTheOneItsOwnOperationGives() throws Exception {
    UUID bruno = UUID.randomUUID();
    ok(call(owner, "POST", "/" + trip + "/members", 1, "{'id':'" + bruno + "','name':'Bruno'}"));
    fill(trip, 3);
    execute("INSERT INTO payment (trip_id, id, from_member_id, to_member_id, amount_minor, amount_currency,"
        + " rate_table_version, rate_from, rate_to, rate_num, rate_den, type, date, method, created_by) VALUES (?, ?, ?,"
        + " ?, 1200, 'EUR', 'legacy-2026-11', 'EUR', 'EUR', 1, 1, 'partial', '2027-04-11', 'Efectivo', ?)",
        trip, UUID.randomUUID(), ana, bruno, owner.id());
    create("/exchange-rates", "{'rates':{'USD':'12/10'}}");

    for (String role : List.of("owner", "editor", "viewer")) {
      Person reader = role.equals("owner") ? owner : person(role);
      if (reader != owner) {
        join(trip, reader, role);
      }
      JsonNode snapshot = body(read(reader, trip)).get("items").get(0);
      assertThat(snapshot.size()).isEqualTo(PARTS.size());
      for (var part : PARTS.entrySet()) {
        assertThat(snapshot.get(part.getKey())).as(role + " " + part.getKey())
            .isEqualTo(ok(get(reader, "/" + trip + part.getValue())));
      }
      assertThat(snapshot.get("trip").get("myAccess").get("role").asString()).isEqualTo(role);
      assertThat(snapshot.get("bookingItems").get("items").size()).isEqualTo(3);
      assertThat(snapshot.get("payments").get("items").size()).isEqualTo(1);
    }
  }

  @Test
  void aTripOfSomeoneElseIsLeftOutWithoutAnError() throws Exception {
    UUID second = createTrip(owner, null);
    Person stranger = person("Zoe");
    UUID foreign = createTrip(stranger, null);

    var response = read(owner, second, foreign, UUID.randomUUID(), trip, second);
    assertThat(ids(response)).containsExactly(second.toString(), trip.toString());
    assertThat(response.body()).doesNotContain(foreign.toString());
    assertThat(response.headers().firstValue("Cache-Control")).hasValue("no-store");
    assertThat(ids(read(stranger, trip))).isEmpty();
  }

  @Test
  void aLongListGivesTheCursorOfItsNextPage() throws Exception {
    fill(trip, 203);
    JsonNode page = body(read(owner, trip)).get("items").get(0).get("bookingItems");
    assertThat(page.get("items").size()).isEqualTo(200);
    JsonNode rest = ok(get(owner, "/" + trip + "/booking-items?limit=200&cursor=" + page.get("nextCursor").asString()));
    assertThat(rest.get("items").size()).isEqualTo(3);
    assertThat(rest.get("nextCursor").isNull()).isTrue();
  }

  /** Pesa cientos de KB con 20 viajes. */
  @Test
  void itTravelsCompressed() throws Exception {
    fill(trip, 50);
    var response = send(as(owner, PATH + "?ids=" + trip).header("Accept-Encoding", "gzip").GET());
    assertThat(response.headers().firstValue("Content-Encoding")).hasValue("gzip");
  }

  @Test
  void personalDataNeverGoesOut() throws Exception {
    create("/members/" + ana + "/personal-data", "{'birthDate':null,'document':null,'city':null,'country':null,"
        + "'phone':'600999888','email':null}");
    assertThat(read(owner, trip).body()).doesNotContain("600999888", "personalData");
  }

  @Test
  void onlyUpToTwentyWellFormedIds() throws Exception {
    Object[] twenty = Stream.generate(UUID::randomUUID).limit(20).toArray();
    assertThat(read(owner, twenty).statusCode()).isEqualTo(200);
    Object[] tooMany = Stream.generate(UUID::randomUUID).limit(21).toArray();
    assertProblem(read(owner, tooMany), 400, "REQUEST_INVALID");
    for (String query : List.of("", "?ids=", "?ids=no-es-un-id")) {
      assertProblem(raw(owner, query), 400, "REQUEST_INVALID");
    }
    assertThat(send(anonymous(PATH + "?ids=" + trip).GET()).statusCode()).isEqualTo(401);
  }

  private void create(String path, String body) throws Exception {
    ok(checked("PUT", "/" + trip + path, json(as(owner, "/api/v1/trips/" + trip + path).header("If-None-Match", "*"),
        "PUT", body.replace('\'', '"'))));
  }

  private void fill(UUID trip, int items) throws Exception {
    execute("INSERT INTO booking_item (trip_id, id, category, title, status, cost_minor, cost_currency, payer_kind,"
        + " participants_mode, split_kind) SELECT ?, uuidv7(), 'food', 'Cena', 'paid', 100, 'EUR', 'none', 'auto',"
        + " 'equal' FROM generate_series(1, ?)", trip, items);
  }
}

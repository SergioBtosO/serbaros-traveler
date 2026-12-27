package com.serbaros.traveler.tripimport;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.contract.Contract;
import com.serbaros.traveler.platform.ApiTestBase;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.yaml.snakeyaml.Yaml;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/** Subida única (03, §5), con el viaje de ejemplo del contrato. */
@ExtendWith(OutputCaptureExtension.class)
class TripImportHttpTest extends ApiTestBase {

  private static final String PATH = "/api/v1/trip-imports";
  private static final JsonMapper JSON = JsonMapper.shared();
  private static final String EXAMPLE = example();
  private static final String ANA = "00000000-0000-4000-8000-000000000011";
  private static final String BRUNO = "00000000-0000-4000-8000-000000000012";
  private static final String GONE = "00000000-0000-4000-8000-0000000000ff";

  /** El del contrato, sin su portada: los adjuntos se prueban en {@code TripFilesTest}. */
  @SuppressWarnings("unchecked")
  private static String example() {
    try {
      Map<String, Object> contract = new Yaml().load(Files.readString(Path.of("openapi/traveler-v1.yaml")));
      var examples = (Map<String, Map<String, Object>>) ((Map<String, Object>) contract.get("components"))
          .get("examples");
      ObjectNode request = JSON.valueToTree(examples.get("ImportTripRequest").get("value"));
      ((ObjectNode) request.at("/bundle/trip")).putNull("coverFileId");
      ((ArrayNode) request.at("/bundle/files")).removeAll();
      return request.toString();
    } catch (java.io.IOException failure) {
      throw new java.io.UncheckedIOException(failure);
    }
  }

  /** Cada prueba sube otro viaje: el id es único en toda la base de datos. */
  private static ObjectNode request(UUID trip) {
    var request = (ObjectNode) JSON.readTree(EXAMPLE);
    ((ObjectNode) request.at("/bundle/trip")).put("id", trip.toString());
    return request;
  }

  private static ObjectNode request(UUID trip, Consumer<ObjectNode> change) {
    ObjectNode request = request(trip);
    change.accept((ObjectNode) request.get("bundle"));
    return request;
  }

  private static ObjectNode at(JsonNode bundle, String pointer) {
    return (ObjectNode) bundle.at(pointer);
  }

  private static ArrayNode list(JsonNode bundle, String pointer) {
    return (ArrayNode) bundle.at(pointer);
  }

  private static String digest(byte[] body) throws Exception {
    return "sha-256=:" + Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-256").digest(body)) + ":";
  }

  private HttpResponse<String> upload(Person person, UUID key, JsonNode request) throws Exception {
    byte[] body = request.toString().getBytes(StandardCharsets.UTF_8);
    return upload(person, key, body, digest(body));
  }

  private HttpResponse<String> upload(Person person, UUID key, byte[] body, String digest) throws Exception {
    var request = as(person, PATH).timeout(Duration.ofSeconds(60)).header("Content-Type", "application/json")
        .POST(BodyPublishers.ofByteArray(body));
    if (key != null) {
      request.header("Idempotency-Key", key.toString());
    }
    if (digest != null) {
      request.header("Content-Digest", digest);
    }
    var response = send(request);
    assertCommonHeaders(response);
    Contract.check("POST", PATH, response);
    return response;
  }

  private JsonNode uploaded(Person person, JsonNode request) throws Exception {
    var response = upload(person, UUID.randomUUID(), request);
    assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
    return body(response);
  }

  private HttpResponse<String> consult(Person person, UUID trip) throws Exception {
    var response = send(as(person, PATH + "/" + trip));
    Contract.check("GET", PATH + "/" + trip, response);
    return response;
  }

  private static long trips(UUID trip) throws Exception {
    return count("SELECT count(*) FROM trip WHERE id = ?", trip);
  }

  // --- Lo que se guarda

  @Test
  void storesTheWholeTripAsItWas() throws Exception {
    Person ana = person("Ana Prueba");
    UUID trip = UUID.randomUUID();
    ObjectNode sent = request(trip, bundle -> {
      ObjectNode person = list(bundle, "/personalData").addObject().put("memberId", BRUNO);
      person.putObject("data").put("birthDate", "1990-01-01").put("document", "DOC-PRUEBA").putNull("city")
          .putNull("country").putNull("phone").put("email", "bruno@example.com");
      ObjectNode item = at(bundle, "/bookingItems/1");
      item.put("sourceKey", "lodging-x").put("manuallyEdited", true).putObject("source").put("kind", "leg")
          .put("routeId", GONE).put("stopId", GONE).put("fromStopId", ANA);
      at(item, "/participants").put("mode", "manual");
      ObjectNode split = item.putObject("split").put("kind", "shares");
      for (JsonNode member : item.at("/participants/memberIds")) {
        split.withArray("entries").addObject().put("memberId", member.asString()).put("shares", 1.25);
      }
      at(bundle, "/trip/members/2").put("status", "inactive");
    });

    JsonNode done = uploaded(ana, sent);

    assertThat(done.get("tripId").asString()).isEqualTo(trip.toString());
    assertThat(done.get("status").asString()).isEqualTo("completed");
    assertThat(done.get("alreadyInAccount").asBoolean()).isFalse();
    assertThat(done.get("notices").isEmpty()).isTrue();
    assertThat(ok(consult(ana, trip))).isEqualTo(done);

    JsonNode bundle = sent.get("bundle");
    JsonNode stored = ok(get(ana, "/" + trip));
    for (String field : List.of("definition", "budgetGoal", "fieldsConfig", "members", "origins", "groups",
        "createdAt")) {
      assertSame(stored.get(field), bundle.at("/trip/" + field), field);
    }
    assertThat(stored.at("/myAccess/role").asString()).isEqualTo("owner");
    assertThat(stored.at("/myAccess/memberId").isNull()).isTrue();
    assertThat(ok(get(ana, "/" + trip + "/members/" + BRUNO + "/personal-data")).toString()).contains("DOC-PRUEBA");

    JsonNode plan = ok(get(ana, "/" + trip + "/plan"));
    for (String field : List.of("agendaRouteId", "paintedCountries", "budget", "routeStyle")) {
      assertSame(plan.get(field), bundle.at("/plan/" + field), field);
    }
    for (String field : List.of("id", "name", "createdAt")) {
      assertSame(plan.at("/routes/0/" + field), bundle.at("/plan/routes/0/" + field), field);
    }
    assertThat(plan.at("/routes/0/stops").size()).isEqualTo(3);
    assertSame(plan.at("/routes/0/stops/1/customRates"), bundle.at("/plan/routes/0/stops/1/customRates"), "tarifas");

    assertEach(ok(get(ana, "/" + trip + "/booking-items")).get("items"), list(bundle, "/bookingItems"),
        "createdAt", "receiptFileId", "receiptName");
    assertEach(ok(get(ana, "/" + trip + "/agenda-entries")).get("items"), list(bundle, "/agendaEntries"),
        "createdAt");
    assertEach(ok(get(ana, "/" + trip + "/experiences")).get("items"), list(bundle, "/experiences"), "createdAt",
        "photoFileId");
    JsonNode gate = ok(get(ana, "/" + trip + "/booking-gate"));
    at(bundle, "/bookingGate").properties().forEach(field ->
        assertSame(gate.get(field.getKey()), field.getValue(), field.getKey()));
    assertThat(ok(get(ana, "/" + trip + "/common-fund")).get("contributions").size()).isEqualTo(3);
    assertThat(ok(get(ana, "/" + trip + "/activity")).at("/items/0/text").asString()).contains(BRUNO);
    assertThat(count("SELECT count(*) FROM security_audit_event WHERE action = 'personal_data_changed'"
        + " AND trip_id = ?", trip)).isEqualTo(1);
  }

  /** Lo que se envió, dentro de lo que devuelve la API, que añade versiones y cálculos. */
  /** Los cuerpos que escribe la app de verdad: los genera {@code trip-upload.integration.spec.ts}. */
  @Test
  void acceptsWhatTheAppSends() throws Exception {
    Person ana = person("Ana Prueba");
    JsonNode requests = JSON.readTree(Files.readString(Path.of("../docs/testing/subidas-S10.json")));
    assertThat(requests.size()).isGreaterThan(1);
    for (JsonNode request : requests) {
      JsonNode result = uploaded(ana, request);
      assertThat(result.at("/alreadyInAccount").asBoolean()).isFalse();
      assertThat(trips(UUID.fromString(request.at("/bundle/trip/id").asString()))).isOne();
    }
  }

  private static void assertEach(JsonNode stored, ArrayNode sent, String... except) {
    assertThat(stored.size()).isEqualTo(sent.size());
    for (JsonNode one : sent) {
      JsonNode same = stored.valueStream().filter(other -> idOf(other).equals(idOf(one))).findFirst().orElseThrow();
      one.properties().forEach(field -> {
        if (!List.of(except).contains(field.getKey())) {
          assertSame(same.get(field.getKey()), field.getValue(), field.getKey());
        }
      });
    }
  }

  private static String idOf(JsonNode element) {
    return element.has("id") ? element.get("id").asString() : element.get("itemKey").asString();
  }

  /** «…:00Z» y «…:00.000Z» son el mismo instante, y 35 y 35.0, el mismo número. */
  private static void assertSame(JsonNode stored, JsonNode sent, String what) {
    assertThat(stored).as(what).isNotNull();
    boolean same = sent.isString() && sent.asString().endsWith("Z")
        ? Instant.parse(stored.asString()).equals(Instant.parse(sent.asString()))
        : stored.equals((one, other) -> one.equals(other)
            || one.isNumber() && other.isNumber() && one.asDouble() == other.asDouble() ? 0 : 1, sent);
    assertThat(same).as(what + ": " + stored + " ≠ " + sent).isTrue();
  }

  /** Aunque ya no tenga tasas propias: ningún {@code trip-<n>} puede nombrar dos tablas (03, §3.1). */
  @Test
  void ratesContinueFromTheHighestVersionTheTripMentions() throws Exception {
    Person ana = person("Ana Prueba");
    UUID trip = UUID.randomUUID();
    uploaded(ana, request(trip, bundle -> at(bundle, "/bookingItems/0/appliedRate").put("tableVersion", "trip-7")));
    assertThat(ok(get(ana, "/" + trip + "/exchange-rates")).get("version").asInt()).isEqualTo(7);

    UUID other = UUID.randomUUID();
    uploaded(ana, request(other, bundle -> {
      at(bundle, "/bookingItems/0/appliedRate").put("tableVersion", "trip-2");
      bundle.putObject("exchangeRates").put("localVersion", 4).putObject("overrides").put("USD", "11/10");
    }));
    JsonNode rates = ok(get(ana, "/" + other + "/exchange-rates"));
    assertThat(rates.get("version").asInt()).isEqualTo(4);
    assertThat(rates.toString()).contains("11/10");
  }

  @Test
  void reportsOldFundOrphansAndBrokenStopReferences() throws Exception {
    Person ana = person("Ana Prueba");
    UUID trip = UUID.randomUUID();
    JsonNode notices = uploaded(ana, request(trip, bundle -> {
      at(bundle, "/commonFund").putObject("legacyOrphans").put("count", 2).putObject("amountEur")
          .put("amountMinor", 1500).put("currency", "EUR");
      at(bundle, "/trip/members/0/itinerary").put("joinStopId", GONE);
      at(bundle, "/bookingItems/0").put("routeStopRef", GONE);
    })).get("notices");

    assertThat(notices.toString()).isEqualTo("[{\"code\":\"LEGACY_FUND_ORPHANS\",\"count\":2,\"amountEurMinor\":1500},"
        + "{\"code\":\"STOP_REFERENCES_BROKEN\",\"count\":2,\"amountEurMinor\":null}]");
    assertThat(ok(consult(ana, trip)).get("notices")).isEqualTo(notices);
    assertThat(ok(get(ana, "/" + trip)).at("/members/0/itinerary/joinStopId").asString()).isEqualTo(GONE);
  }

  // --- Entero o nada

  @Test
  void aCentOfDifferenceStoresNothing() throws Exception {
    Person ana = person("Ana Prueba");
    UUID trip = UUID.randomUUID();
    ObjectNode request = request(trip);
    at(request, "/netBalances/0").put("netMinor", 17001);
    UUID key = UUID.randomUUID();
    assertProblem(upload(ana, key, request), 422, "IMPORT_BALANCE_MISMATCH");

    ObjectNode incomplete = request(trip);
    list(incomplete, "/netBalances").remove(2);
    assertProblem(upload(ana, key, incomplete), 422, "IMPORT_BALANCE_MISMATCH");

    assertThat(trips(trip)).isZero();
    assertProblem(consult(ana, trip), 404, "TRIP_NOT_FOUND");
    // La clave no se gasta: corregido, entra.
    assertThat(upload(ana, key, request(trip)).statusCode()).isEqualTo(201);
  }

  @ParameterizedTest
  @ValueSource(strings = {"member", "participant", "payer", "exactSplit", "equalPayerWithMember", "origin", "group",
      "agendaRoute", "stopTwice", "countryTwice", "originTwice", "taskTwice", "itemTwice", "dates", "rate", "rateTo",
      "contributor", "eurTooLarge", "minMax", "file", "payment", "experienceTwice", "autoSplit"})
  void rejectsABundleThatDoesNotAddUp(String broken) throws Exception {
    UUID trip = UUID.randomUUID();
    ObjectNode request = request(trip, bundle -> {
      switch (broken) {
        case "member" -> list(bundle, "/trip/members").add(bundle.at("/trip/members/0").deepCopy());
        case "participant" -> list(bundle, "/bookingItems/0/participants/memberIds").add(GONE);
        case "payer" -> at(bundle, "/bookingItems/0/payer").put("memberId", GONE);
        case "exactSplit" -> {
          at(bundle, "/bookingItems/0/participants").put("mode", "manual").putArray("memberIds").add(ANA);
          at(bundle, "/bookingItems/0").putObject("split").put("kind", "exact").putArray("entries").addObject()
              .put("memberId", ANA).put("amountMinor", 29999);
        }
        case "autoSplit" -> {
          at(bundle, "/bookingItems/0/participants").putArray("memberIds").add(ANA);
          at(bundle, "/bookingItems/0").putObject("split").put("kind", "exact").putArray("entries").addObject()
              .put("memberId", ANA).put("amountMinor", 30000);
        }
        case "equalPayerWithMember" -> at(bundle, "/bookingItems/0/payer").put("kind", "fund");
        case "origin" -> at(bundle, "/trip/members/0/livesIn").put("originId", GONE);
        case "group" -> list(bundle, "/trip/groups/0/memberIds").add(GONE);
        case "agendaRoute" -> at(bundle, "/plan").put("agendaRouteId", GONE);
        case "stopTwice" -> list(bundle, "/plan/routes/0/stops").add(bundle.at("/plan/routes/0/stops/0").deepCopy());
        case "countryTwice" ->
            list(bundle, "/plan/paintedCountries").add(bundle.at("/plan/paintedCountries/0").deepCopy());
        case "originTwice" -> list(bundle, "/trip/origins").add(
            ((ObjectNode) bundle.at("/trip/origins/0").deepCopy()).put("id", GONE).put("name", " MADRID "));
        case "taskTwice" ->
            list(bundle, "/bookingGate/checklist").add(bundle.at("/bookingGate/checklist/0").deepCopy());
        case "itemTwice" -> list(bundle, "/bookingItems").add(bundle.at("/bookingItems/0").deepCopy());
        case "dates" -> at(bundle, "/bookingItems/0").put("endDate", "2027-04-09");
        case "rate" -> at(bundle, "/bookingItems/0/appliedRate").put("from", "USD");
        case "rateTo" -> at(bundle, "/bookingItems/0/appliedRate").put("to", "USD");
        case "contributor" -> at(bundle, "/commonFund/contributions/0").put("memberId", GONE);
        case "eurTooLarge" ->
            at(bundle, "/commonFund/contributions/0/amountEur").put("amountMinor", 9_007_199_254_740_991L);
        case "minMax" -> at(bundle, "/trip/definition").put("membersMin", 9).put("membersMax", 2);
        case "file" -> at(bundle, "/bookingItems/0").put("receiptFileId", GONE);
        case "payment" -> payment(bundle, ANA, ANA);
        case "experienceTwice" -> list(bundle, "/experiences").add(bundle.at("/experiences/0").deepCopy());
        default -> throw new IllegalArgumentException(broken);
      }
    });
    assertProblem(upload(person("Ana Prueba"), UUID.randomUUID(), request), 422, "IMPORT_BUNDLE_INCONSISTENT");
    assertThat(trips(trip)).isZero();
  }

  private static void payment(JsonNode bundle, String from, String to) {
    ObjectNode payment = list(bundle, "/payments").addObject().put("id", UUID.randomUUID().toString())
        .put("createdAt", "2027-04-20T10:00:00Z").put("from", from).put("to", to).put("type", "partial")
        .put("date", "2027-04-20").put("method", "Bizum / Nequi").put("notes", "").putNull("receiptFileId")
        .put("receiptName", "");
    payment.putObject("amount").put("amountMinor", 1080).put("currency", "USD");
    payment.putObject("appliedRate").put("tableVersion", "legacy-2026-11").put("from", "USD").put("to", "EUR")
        .put("rate", "100/108");
  }

  @Test
  void paymentsMoveTheBalances() throws Exception {
    UUID trip = UUID.randomUUID();
    ObjectNode request = request(trip, bundle -> payment(bundle, BRUNO, ANA));
    at(request, "/netBalances/0").put("netMinor", 16000);
    at(request, "/netBalances/1").put("netMinor", -3000);
    Person ana = person("Ana Prueba");
    uploaded(ana, request);
    JsonNode payment = ok(get(ana, "/" + trip + "/payments")).at("/items/0");
    assertThat(payment.at("/method").asString()).isEqualTo("Bizum / Nequi");
    assertThat(payment.at("/appliedRate/rate").asString()).isEqualTo("100/108");
  }

  @ParameterizedTest
  @ValueSource(strings = {"files", "version", "unknown", "code", "title", "instant", "impossibleInstant", "itemKey",
      "missing", "rates", "surrogate"})
  void rejectsWhatTheContractDoesNotAllow(String broken) throws Exception {
    UUID trip = UUID.randomUUID();
    ObjectNode request = request(trip, bundle -> {
      switch (broken) {
        case "files" -> list(bundle, "/files").addObject().put("fileId", GONE);
        case "version" -> bundle.put("formatVersion", 2);
        case "unknown" -> bundle.put("legacyId", "x");
        case "code" -> at(bundle, "/bookingItems/0").put("category", "LODGING");
        case "title" -> at(bundle, "/trip/definition").put("title", "a".repeat(201));
        case "instant" -> at(bundle, "/trip").put("createdAt", 1_800_000_000);
        case "impossibleInstant" -> at(bundle, "/trip").put("createdAt", "2027-02-30T09:30:00Z");
        case "itemKey" -> at(bundle, "/experiences/0").put("itemKey", "entry:nada");
        case "missing" -> at(bundle, "/bookingItems/0").remove("receiptFileId");
        case "rates" -> bundle.putObject("exchangeRates").put("localVersion", 1).putObject("overrides")
            .put("EUR", "1/1");
        case "surrogate" -> at(bundle, "/trip/definition").put("title", "a\u0000b");
        default -> throw new IllegalArgumentException(broken);
      }
    });
    assertProblem(upload(person("Ana Prueba"), UUID.randomUUID(), request), 400, "REQUEST_INVALID");
    assertThat(trips(trip)).isZero();
  }

  @Test
  void limitsActiveMembers() throws Exception {
    ObjectNode request = request(UUID.randomUUID(), bundle -> {
      for (int added = 0; added < 97; added++) {
        list(bundle, "/trip/members").add(
            ((ObjectNode) bundle.at("/trip/members/2").deepCopy()).put("id", UUID.randomUUID().toString()));
      }
    });
    assertProblem(upload(person("Ana Prueba"), UUID.randomUUID(), request), 409, "TRIP_MEMBERS_LIMIT");
  }

  // --- Cabeceras

  @Test
  void checksTheDigestOfTheReceivedBytes() throws Exception {
    Person ana = person("Ana Prueba");
    byte[] body = request(UUID.randomUUID()).toString().getBytes(StandardCharsets.UTF_8);
    byte[] other = "otro".getBytes(StandardCharsets.UTF_8);
    assertProblem(upload(ana, UUID.randomUUID(), body, digest(other)), 400, "CONTENT_DIGEST_MISMATCH");
    assertProblem(upload(ana, UUID.randomUUID(), body, null), 400, "REQUEST_INVALID");
    assertProblem(upload(ana, UUID.randomUUID(), body, "sha-256=:corto:"), 400, "REQUEST_INVALID");
    assertProblem(upload(ana, null, body, digest(body)), 400, "IDEMPOTENCY_KEY_REQUIRED");
  }

  // --- Repeticiones y conflictos

  @Test
  void theSameRequestTwiceGivesTheFirstResult() throws Exception {
    Person ana = person("Ana Prueba");
    UUID trip = UUID.randomUUID();
    UUID key = UUID.randomUUID();
    var first = upload(ana, key, request(trip));
    assertThat(first.headers().firstValue("Idempotency-Replayed")).isEmpty();
    var again = upload(ana, key, request(trip));
    assertThat(again.headers().firstValue("Idempotency-Replayed")).hasValue("true");
    assertThat(body(again)).isEqualTo(body(first));

    ObjectNode changed = request(trip, bundle -> at(bundle, "/trip/definition").put("title", "Otro"));
    assertProblem(upload(ana, key, changed), 422, "IDEMPOTENCY_KEY_REUSED");

    // Con otra clave, el viaje ya está en la cuenta y no cambia, aunque lo enviado sea distinto.
    var existing = upload(ana, UUID.randomUUID(), changed);
    assertThat(existing.headers().firstValue("Idempotency-Replayed")).isEmpty();
    assertThat(body(existing).get("alreadyInAccount").asBoolean()).isTrue();
    assertThat(ok(get(ana, "/" + trip)).at("/definition/title").asString()).isNotEqualTo("Otro");
  }

  @Test
  void anotherMemberSeesItIsAlreadyInTheirAccount() throws Exception {
    Person ana = person("Ana Prueba");
    Person bruno = person("Bruno Prueba");
    UUID trip = UUID.randomUUID();
    uploaded(ana, request(trip));
    join(trip, bruno, "viewer");

    assertThat(uploaded(bruno, request(trip)).get("alreadyInAccount").asBoolean()).isTrue();
    assertThat(ok(get(bruno, "/" + trip)).at("/myAccess/role").asString()).isEqualTo("viewer");
    assertProblem(consult(bruno, trip), 404, "RESOURCE_NOT_FOUND");
  }

  /** Dos personas migraron el mismo respaldo: comparten id ({@code D-24}). También quien lo subió y ya no está. */
  @Test
  void aStrangerLearnsNothing() throws Exception {
    Person ana = person("Ana Prueba");
    Person carla = person("Carla Prueba");
    UUID trip = UUID.randomUUID();
    UUID key = UUID.randomUUID();
    uploaded(ana, request(trip));
    var problem = assertProblem(upload(carla, UUID.randomUUID(), request(trip)), 409, "IMPORT_NOT_AVAILABLE");
    assertThat(problem.toString()).doesNotContain(trip.toString());
    assertProblem(consult(carla, trip), 404, "TRIP_NOT_FOUND");

    join(trip, carla, "owner");
    execute("DELETE FROM trip_membership WHERE trip_id = ? AND user_id = ?", trip, ana.id());
    assertProblem(upload(ana, key, request(trip)), 409, "IMPORT_NOT_AVAILABLE");
    assertProblem(consult(ana, trip), 404, "TRIP_NOT_FOUND");
  }

  @Test
  void aDeletedTripCanBeUploadedAgain() throws Exception {
    Person ana = person("Ana Prueba");
    UUID trip = UUID.randomUUID();
    UUID key = UUID.randomUUID();
    assertThat(upload(ana, key, request(trip)).statusCode()).isEqualTo(201);
    assertThat(call(ana, "DELETE", "/" + trip, 1, null).statusCode()).isEqualTo(204);

    // Repetir la petición vieja no lo resucita sin querer.
    assertProblem(upload(ana, key, request(trip)), 409, "IDEMPOTENT_RESULT_GONE");
    assertThat(trips(trip)).isZero();
    assertThat(uploaded(ana, request(trip)).get("alreadyInAccount").asBoolean()).isFalse();
  }

  @Test
  void simultaneousUploadsStoreOneTrip() throws Exception {
    Person ana = person("Ana Prueba");
    Person carla = person("Carla Prueba");
    UUID trip = UUID.randomUUID();
    UUID key = UUID.randomUUID();
    Callable<Integer> same = () -> upload(ana, key, request(trip)).statusCode();
    Callable<Integer> otherKey = () -> upload(ana, UUID.randomUUID(), request(trip)).statusCode();
    UUID contested = UUID.randomUUID();
    try (var threads = Executors.newFixedThreadPool(4)) {
      for (var result : threads.invokeAll(List.of(same, same, otherKey, otherKey))) {
        assertThat(result.get()).isEqualTo(201);
      }
      var results = threads.invokeAll(List.of(
          () -> upload(ana, UUID.randomUUID(), request(contested)).statusCode(),
          () -> upload(carla, UUID.randomUUID(), request(contested)).statusCode()));
      assertThat(List.of(results.get(0).get(), results.get(1).get())).containsExactlyInAnyOrder(201, 409);
    }
    assertThat(trips(trip)).isEqualTo(1);
    assertThat(count("SELECT count(*) FROM trip_import WHERE trip_id = ?", trip)).isEqualTo(1);
  }

  // --- Tamaño y privacidad

  /** Las cinco colecciones al máximo, cerca de los 5 MB. */
  @Test
  void storesTheLargestTripInTime() throws Exception {
    Person ana = person("Ana Prueba");
    UUID trip = UUID.randomUUID();
    ObjectNode request = request(trip, bundle -> {
      for (String pointer : List.of("/bookingItems", "/agendaEntries", "/commonFund/contributions")) {
        ArrayNode all = list(bundle, pointer);
        var model = (ObjectNode) all.get(pointer.equals("/bookingItems") ? 1 : 0).deepCopy();
        if (pointer.equals("/bookingItems")) {
          model.put("status", "pending").put("notes", "x".repeat(300));
        } else if (pointer.equals("/commonFund/contributions")) {
          model.putObject("amountEur").put("amountMinor", 0).put("currency", "EUR");
        }
        while (all.size() < 2000) {
          all.add(model.deepCopy().put("id", UUID.randomUUID().toString()));
        }
      }
      while (list(bundle, "/payments").size() < 2000) {
        payment(bundle, ANA, BRUNO);
        payment(bundle, BRUNO, ANA);
      }
      while (list(bundle, "/experiences").size() < 2000) {
        list(bundle, "/experiences").add(((ObjectNode) bundle.at("/experiences/0").deepCopy())
            .put("itemKey", "booking:" + UUID.randomUUID()).put("review", "y".repeat(100)));
      }
    });
    int size = request.toString().length();
    assertThat(size).isBetween(4_000_000, 5_242_880);
    long start = System.nanoTime();
    uploaded(ana, request);
    Duration elapsed = Duration.ofNanos(System.nanoTime() - start);
    System.out.println("Subida de " + size + " bytes: " + elapsed.toMillis() + " ms");
    assertThat(elapsed).isLessThan(Duration.ofSeconds(20));
    assertThat(count("SELECT count(*) FROM booking_item WHERE trip_id = ?", trip)).isEqualTo(2000);
  }

  @Test
  void contentNeverReachesTheLogs(CapturedOutput output) throws Exception {
    String secret = "ZZ-FICTICIO-0077";
    Person ana = person("Ana Prueba");
    Consumer<ObjectNode> withSecret = bundle -> {
      at(bundle, "/bookingItems/0").put("code", secret);
      at(bundle, "/trip/members/0").put("name", secret);
    };
    uploaded(ana, request(UUID.randomUUID(), withSecret));
    for (Consumer<ObjectNode> broken : List.<Consumer<ObjectNode>>of(
        bundle -> at(bundle, "/bookingItems/0").put("category", secret),
        bundle -> bundle.put(secret, secret),
        bundle -> at(bundle, "/bookingItems/0/payer").put("memberId", secret),
        bundle -> at(bundle, "/bookingItems/0").put("endDate", "2020-01-01"))) {
      var response = upload(ana, UUID.randomUUID(), request(UUID.randomUUID(), withSecret.andThen(broken)));
      assertThat(response.statusCode()).isIn(400, 422);
      assertThat(response.body()).doesNotContain(secret);
    }
    assertThat(output.getAll()).doesNotContain(secret);
  }
}

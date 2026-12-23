package com.serbaros.traveler.platform;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.contract.Contract;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/** Peticiones a {@code /api/v1} como las de la app. Cada respuesta se compara con el contrato. */
public abstract class ApiTestBase extends TripTestBase {

  private static final String ROOT = "/api/v1/trips";

  /** @param version la de {@code If-Match}, o {@code null} */
  protected HttpResponse<String> call(Person person, String method, String path, Integer version, String body)
      throws Exception {
    return call(person, method, path, version, UUID.randomUUID(), body);
  }

  protected HttpResponse<String> call(Person person, String method, String path, Integer version, UUID key,
      String body) throws Exception {
    var request = as(person, ROOT + path).header("Idempotency-Key", key.toString());
    if (version != null) {
      request.header("If-Match", "\"" + version + "\"");
    }
    return checked(method, path, json(request, method, body == null ? "" : body.replace('\'', '"')));
  }

  protected HttpResponse<String> checked(String method, String path, HttpRequest.Builder request) throws Exception {
    var response = send(request);
    assertCommonHeaders(response);
    Contract.check(method, ROOT + path, response);
    return response;
  }

  protected HttpResponse<String> get(Person person, String path) throws Exception {
    return checked("GET", path, as(person, ROOT + path));
  }

  /** El cuerpo de una respuesta correcta. */
  protected static JsonNode ok(HttpResponse<String> response) {
    assertThat(response.statusCode()).as(response.body()).isBetween(200, 201);
    return body(response);
  }

  protected static void assertConflict(HttpResponse<String> response, String type, UUID id, Integer current) {
    var aggregate = assertProblem(response, 409, "VERSION_CONFLICT").get("aggregate");
    assertThat(aggregate.get("type").asString()).isEqualTo(type);
    assertThat(aggregate.get("id").asString()).isEqualTo(id.toString());
    assertThat(aggregate.get("currentVersion").isNull() ? null : aggregate.get("currentVersion").asInt())
        .isEqualTo(current);
  }

  protected static String definition(String title, String start, String end, int min, int max, String currency) {
    return "{'title':'" + title + "','startDate':" + quoted(start) + ",'endDate':" + quoted(end) + ",'membersMin':"
        + min + ",'membersMax':" + max + ",'baseCurrency':'" + currency + "'}";
  }

  protected static String quoted(Object value) {
    return value == null ? "null" : "'" + value + "'";
  }

  /** Lo que la app haría: crear el viaje por la API, con quien lo crea como integrante. */
  protected UUID createTrip(Person person, UUID organizer) throws Exception {
    UUID trip = UUID.randomUUID();
    ok(call(person, "POST", "", null, newTrip(trip, UUID.randomUUID(), organizer)));
    return trip;
  }

  protected static String newTrip(UUID trip, UUID route, UUID organizer) {
    return "{'id':'" + trip + "','definition':" + definition("Viaje de prueba", "2027-04-10", "2027-04-16", 1, 4, "EUR")
        + ",'budgetGoal':{'scope':'person','amount':{'amountMinor':60000,'currency':'EUR'}},'firstRouteId':'" + route
        + "','organizer':" + (organizer == null ? "null" : "{'memberId':'" + organizer + "','name':'Ana Prueba'}") + "}";
  }
}

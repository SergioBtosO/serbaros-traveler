package com.serbaros.traveler.planning;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.platform.ApiTestBase;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

class PlanHttpTest extends ApiTestBase {

  private Person owner;
  private Person editor;
  private UUID trip;
  private UUID route;

  @BeforeEach
  void newTrip() throws Exception {
    owner = person("Ana");
    editor = person("Edu");
    trip = createTrip(owner, UUID.randomUUID());
    join(trip, editor, "editor");
    route = UUID.fromString(ok(get(owner, "/" + trip + "/plan")).get("agendaRouteId").asString());
  }

  private JsonNode edit(String method, String path, int version, String body) throws Exception {
    return ok(call(editor, method, "/" + trip + "/plan" + path, version, body));
  }

  private static String stop(UUID id, String name, double lat, double lon, String extra) {
    return "{'id':'" + id + "','place':{'name':'" + name + "','countryKey':'Spain','countryNameEs':'España',"
        + "'countryNameEn':'Spain','point':{'lat':" + lat + ",'lon':" + lon + "}},'paint':{'color':'#10b981',"
        + "'category':'visited'},'paintCountry':true" + extra + "}";
  }

  private UUID addStop(int version, String name, double lat, double lon) throws Exception {
    UUID id = UUID.randomUUID();
    edit("POST", "/routes/" + route + "/stops", version, stop(id, name, lat, lon, ""));
    return id;
  }

  private static List<String> names(JsonNode route) {
    List<String> names = new ArrayList<>();
    route.get("stops").forEach(stop -> names.add(stop.get("place").get("name").asString()));
    return names;
  }

  private String lastNote() throws Exception {
    return ok(get(owner, "/" + trip + "/activity?limit=1")).get("items").get(0).get("text").asString()
        .replace('\u00a0', ' ');
  }

  @Test
  void aNewPlanHasTheDefaultsOfTheApp() throws Exception {
    var response = get(editor, "/" + trip + "/plan");
    assertThat(response.headers().firstValue("ETag")).hasValue("\"1\"");
    JsonNode plan = ok(response);
    assertThat(plan.get("budget").toString()).isEqualTo("{\"tier\":\"mid\",\"displayCurrency\":\"EUR\"}");
    assertThat(plan.get("routes").get(0).get("name").asString()).isEqualTo("Ruta 1");
    assertThat(plan.get("routeStyle").toString()).isEqualTo("{\"curveStyle\":\"arc\",\"dashStyle\":\"animated\","
        + "\"width\":2.2,\"curvature\":35.0,\"colorMode\":\"custom\",\"color\":\"#38bdf8\",\"opacity\":0.9,"
        + "\"showArrows\":true,\"showRoutes\":true}");
  }

  @Test
  void stopsAreAddedMovedChangedAndRemoved() throws Exception {
    UUID seville = UUID.randomUUID();
    UUID key = UUID.randomUUID();
    String path = "/" + trip + "/plan/routes/" + route + "/stops";
    String body = stop(seville, "Sevilla", 37.3891, -5.9845, "");
    JsonNode plan = ok(call(editor, "POST", path, 1, key, body));
    assertThat(plan.get("routes").get(0).get("stops").get(0).get("nights").asInt()).isEqualTo(2);
    assertThat(plan.get("paintedCountries").get(0).get("countryKey").asString()).isEqualTo("Spain");
    assertThat(lastNote()).isEqualTo("Se añadió parada #1: Sevilla (2 noches)");
    var repeated = call(editor, "POST", path, 1, key, body);
    assertThat(ok(repeated)).isEqualTo(plan);
    assertThat(repeated.headers().firstValue("Idempotency-Replayed")).hasValue("true");
    assertProblem(call(editor, "POST", path, 2, body), 409, "ID_ALREADY_EXISTS");

    UUID granada = addStop(2, "Granada", 37.1773, -3.5986);
    UUID rome = addStop(3, "Roma", 41.9028, 12.4964);
    String stops = "/routes/" + route + "/stops/";
    assertThat(names(edit("PUT", stops + rome + "/position", 4, "{'index':0}").get("routes").get(0)))
        .containsExactly("Roma", "Sevilla", "Granada");
    assertProblem(call(editor, "PUT", "/" + trip + "/plan" + stops + rome + "/position", 5, "{'index':3}"), 422,
        "STOP_INDEX_OUT_OF_RANGE");
    edit("PUT", stops + rome + "/nights", 5, "{'nights':0}");
    assertThat(lastNote()).isEqualTo("Noches en Roma ajustadas a 0");
    edit("PUT", stops + seville + "/custom-rates/leg", 6, "{'rate':{'amountMinor':120200,'currency':'EUR'}}");
    assertThat(lastNote()).isEqualTo("Costo de transporte hacia Sevilla ajustado a 1.202,00 €");
    edit("PUT", stops + seville + "/leg-connection", 7, "{'connected':false}");
    JsonNode moved = edit("PUT", stops + seville + "/transport", 8, "{'mode':'ship'}").get("routes").get(0)
        .get("stops").get(1);
    assertThat(moved.get("connectedFromPrev").asBoolean()).isTrue();
    assertThat(moved.get("customRates").get("leg").isNull()).isTrue();
    assertProblem(call(editor, "PUT", "/" + trip + "/plan" + stops + rome + "/leg-connection", 9,
        "{'connected':false}"), 422, "STOP_HAS_NO_LEG");
    JsonNode free = edit("PUT", "/routes/" + route + "/free-stays", 9, "{'stopIds':['" + granada + "'],'free':true}")
        .get("routes").get(0).get("stops").get(2);
    assertThat(free.get("isFreeStay").asBoolean()).isTrue();
    assertThat(edit("POST", "/routes/" + route + "/reset-custom-rates", 10, "").get("routes").get(0).get("stops")
        .get(2).get("customRates").get("lodging").isNull()).isTrue();
    assertThat(names(edit("DELETE", stops + seville, 11, "").get("routes").get(0))).containsExactly("Roma", "Granada");
    assertProblem(call(editor, "PUT", path + "/" + granada + "/custom-rates/otra", 12, "{'rate':null}"), 400,
        "REQUEST_INVALID");
    assertConflict(call(editor, "DELETE", path + "/" + granada, 11, ""), "TripPlan", trip, 12);
  }

  @Test
  void invalidStopsAreRejected() throws Exception {
    String path = "/" + trip + "/plan/routes/" + route + "/stops";
    String valid = stop(UUID.randomUUID(), "Sevilla", 37.5, -5.5, ",'nights':1");
    for (String invalid : List.of(valid.replace("'nights':1", "'nights':null"), valid.replace("'nights':1", "'nights':3651"),
        valid.replace("'nights':1", "'transportFromPrev':null"), valid.replace("'nights':1", "'transportFromPrev':'coche'"),
        valid.replace("'Spain','countryNameEs'", "null,'countryNameEs'"), valid.replace("'Spain','countryNameEs'", "'','countryNameEs'"),
        valid.replace("37.5", "-91"), valid.replace("37.5", "'37.5'"), valid.replace("#10b981", "#10b9"),
        valid.replace("true", "'true'"))) {
      assertThat(invalid).isNotEqualTo(valid);
      assertProblem(call(editor, "POST", path, 1, invalid), 400, "REQUEST_INVALID");
    }
    String style = "{'curveStyle':'arc','dashStyle':'solid','width':%s,'curvature':0,'colorMode':'custom',"
        + "'color':'#fff','opacity':1,'showArrows':true,'showRoutes':false}";
    for (String width : List.of("0", "-1", "1e999", "null", "'2'")) {
      assertProblem(call(editor, "PUT", "/" + trip + "/plan/route-style", 1, style.formatted(width)), 400,
          "REQUEST_INVALID");
    }
    assertThat(edit("PUT", "/route-style", 1, style.formatted("3")).get("routeStyle").get("width").asDouble())
        .isEqualTo(3);
    assertThat(edit("PUT", "/budget-settings", 2, "{'tier':'comfort','displayCurrency':'JPY'}").get("budget")
        .get("tier").asString()).isEqualTo("comfort");
  }

  @Test
  void routesAreCopiedRenamedAndDeleted() throws Exception {
    addStop(1, "Sevilla", 37.3891, -5.9845);
    addStop(2, "Granada", 37.1773, -3.5986);
    UUID copy = UUID.randomUUID();
    JsonNode copied = edit("POST", "/routes", 3, "{'id':'" + copy + "','copyFromRouteId':'" + route + "'}")
        .get("routes").get(1);
    assertThat(copied.get("name").asString()).isEqualTo("Ruta 1 (copia)");
    assertThat(names(copied)).containsExactly("Sevilla", "Granada");
    UUID third = UUID.randomUUID();
    edit("POST", "/routes", 4, "{'id':'" + third + "','copyFromRouteId':null,'name':'Costa'}");
    assertProblem(call(editor, "POST", "/" + trip + "/plan/routes", 5,
        "{'id':'" + UUID.randomUUID() + "','copyFromRouteId':null}"), 409, "ROUTE_LIMIT_REACHED");
    assertProblem(call(editor, "POST", "/" + trip + "/plan/routes", 5,
        "{'id':'" + UUID.randomUUID() + "','copyFromRouteId':null,'name':null}"), 400, "REQUEST_INVALID");
    edit("PATCH", "/routes/" + copy, 5, "{'name':'Interior'}");
    assertThat(lastNote()).isEqualTo("Ruta renombrada: Ruta 1 (copia) → Interior");

    // La ruta que alguien edita desaparece: vuelve a ver la de agenda.
    String mine = "/" + trip + "/my-state";
    assertThat(ok(get(editor, mine)).toString())
        .isEqualTo("{\"editingRouteId\":\"" + route + "\",\"source\":\"agenda-fallback\"}");
    ok(call(editor, "PUT", mine, null, "{'editingRouteId':'" + copy + "'}"));
    assertThat(ok(get(editor, mine)).get("source").asString()).isEqualTo("selected");
    assertThat(ok(get(owner, mine)).get("source").asString()).isEqualTo("agenda-fallback");
    assertProblem(call(editor, "PUT", mine, null, "{'editingRouteId':'" + UUID.randomUUID() + "'}"), 422,
        "REFERENCE_INVALID");
    JsonNode deleted = edit("DELETE", "/routes/" + copy, 6, "");
    assertThat(deleted.get("agendaRouteChanged").asBoolean()).isFalse();
    assertThat(deleted.get("bookingGate").isNull()).isTrue();
    assertThat(deleted.get("plan").get("routes").size()).isEqualTo(2);
    assertThat(ok(get(editor, mine)).get("editingRouteId").asString()).isEqualTo(route.toString());
  }

  @Test
  void anotherAgendaRouteMustBeApprovedAgain() throws Exception {
    UUID other = UUID.randomUUID();
    edit("POST", "/routes", 1, "{'id':'" + other + "','copyFromRouteId':null}");
    execute("UPDATE booking_gate SET route_approved = true, budget_approved = true, approved = true WHERE trip_id = ?",
        trip);
    String agenda = "/" + trip + "/plan/agenda-route";
    assertProblem(call(editor, "PUT", agenda, 2, "{'routeId':'" + other + "'}"), 403, "PERMISSION_DENIED");
    assertProblem(call(editor, "DELETE", "/" + trip + "/plan/routes/" + route, 2, ""), 403, "PERMISSION_DENIED");
    JsonNode same = ok(call(owner, "PUT", agenda, 2, "{'routeId':'" + route + "'}"));
    assertThat(same.get("bookingGate").toString()).isEqualTo("{\"version\":1,\"routeApproved\":true}");
    assertThat(same.get("plan").get("version").asInt()).isEqualTo(2);

    JsonNode chosen = ok(call(owner, "PUT", agenda, 2, "{'routeId':'" + other + "'}"));
    assertThat(chosen.get("bookingGate").toString()).isEqualTo("{\"version\":2,\"routeApproved\":false}");
    assertThat(chosen.get("plan").get("agendaRouteId").asString()).isEqualTo(other.toString());
    assertThat(audited("agenda_route_changed", "success", owner, trip, other)).isOne();
    assertThat(count("SELECT count(*) FROM booking_gate WHERE trip_id = ? AND budget_approved AND approved", trip))
        .isOne();

    JsonNode deleted = ok(call(owner, "DELETE", "/" + trip + "/plan/routes/" + other, 3, ""));
    assertThat(deleted.get("agendaRouteChanged").asBoolean()).isTrue();
    assertThat(deleted.get("plan").get("agendaRouteId").asString()).isEqualTo(route.toString());
    assertProblem(call(owner, "DELETE", "/" + trip + "/plan/routes/" + route, 4, ""), 409,
        "ROUTE_LAST_CANNOT_BE_DELETED");
  }

  @Test
  void countriesAreToggledAndTheMapCleared() throws Exception {
    addStop(1, "Sevilla", 37.3891, -5.9845);
    String italy = "{'countryKey':'Italy','nameEs':'Italia','nameEn':'Italy','brush':{'color':'%s','category':'lived'}}";
    assertThat(edit("POST", "/toggle-country", 2, italy.formatted("#111111")).get("outcome").asString())
        .isEqualTo("painted");
    assertThat(edit("POST", "/toggle-country", 3, italy.formatted("#222222")).get("outcome").asString())
        .isEqualTo("recolored");
    assertThat(edit("POST", "/toggle-country", 4, italy.formatted("#222222")).get("outcome").asString())
        .isEqualTo("unpainted");
    JsonNode cleared = edit("POST", "/routes/" + route + "/clear-map", 5, "");
    assertThat(cleared.get("paintedCountries").size()).isZero();
    assertThat(cleared.get("routes").get(0).get("stops").size()).isZero();
    assertThat(lastNote()).isEqualTo("Mapa y paradas de la ruta en edición restablecidos");
  }

  @Test
  void membersMayCiteOnlyExistingStops() throws Exception {
    UUID stop = addStop(1, "Sevilla", 37.3891, -5.9845);
    JsonNode found = ok(get(owner, "/" + trip));
    String member = "/" + trip + "/members/" + found.get("members").get(0).get("id").asString();
    String update = "{'name':'Ana','role':'%s','color':'#ABC','livesIn':{'kind':'none'},'itinerary':"
        + "{'joinStopId':'%s','leaveStopId':null,'arrivalMode':null,'departureMode':null,'returnTo':''}}";
    ok(call(owner, "PUT", member, 1, update.formatted("organizer", stop)));
    edit("DELETE", "/routes/" + route + "/stops/" + stop, 2, "");
    // La parada ya no existe, pero esa referencia no cambia (D-115).
    ok(call(owner, "PUT", member, 2, update.formatted("guest", stop)));
    assertProblem(call(owner, "PUT", member, 3, update.formatted("guest", UUID.randomUUID())), 422,
        "REFERENCE_INVALID");
  }
}

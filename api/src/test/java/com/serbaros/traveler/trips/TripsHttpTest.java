package com.serbaros.traveler.trips;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.platform.ApiTestBase;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

class TripsHttpTest extends ApiTestBase {

  private Person owner;
  private Person editor;
  private UUID ana;
  private UUID trip;

  @BeforeEach
  void newTrip() throws Exception {
    owner = person("Ana");
    editor = person("Edu");
    ana = UUID.randomUUID();
    trip = createTrip(owner, ana);
    join(trip, editor, "editor");
  }

  private JsonNode change(String method, String path, int version, String body) throws Exception {
    return ok(call(owner, method, "/" + trip + path, version, body));
  }

  private UUID add(int version, String extra) throws Exception {
    UUID id = UUID.randomUUID();
    change("POST", "/members", version, "{'id':'" + id + "','name':'Bruno'" + extra + "}");
    return id;
  }

  // --- Crear, listar y borrar

  @Test
  void aNewTripHasPlanGateAndOwner() throws Exception {
    UUID id = UUID.randomUUID();
    UUID route = UUID.randomUUID();
    UUID key = UUID.randomUUID();
    var response = call(owner, "POST", "", null, key, newTrip(id, route, ana));
    JsonNode created = ok(response);
    assertThat(response.statusCode()).isEqualTo(201);
    assertThat(response.headers().firstValue("ETag")).hasValue("\"1\"");
    assertThat(response.headers().firstValue("Idempotency-Replayed")).isEmpty();
    assertThat(created.get("myAccess").toString())
        .isEqualTo("{\"role\":\"owner\",\"memberId\":\"" + ana + "\"}");
    assertThat(created.get("members").get(0).get("role").asString()).isEqualTo("organizer");
    assertThat(created.get("members").get(0).get("color").asString()).isEqualTo("#22d3ee");
    assertThat(created.get("cover").isNull()).isTrue();
    assertThat(ok(get(owner, "/" + id + "/plan")).get("agendaRouteId").asString()).isEqualTo(route.toString());
    assertThat(count("SELECT count(*) FROM booking_checklist_task WHERE trip_id = ?", id)).isEqualTo(4);

    var repeated = call(owner, "POST", "", null, key, newTrip(id, route, ana));
    assertThat(repeated.statusCode()).isEqualTo(201);
    assertThat(repeated.headers().firstValue("Idempotency-Replayed")).hasValue("true");
    assertThat(body(repeated)).isEqualTo(created);
    assertProblem(call(owner, "POST", "", null, key, newTrip(id, route, null)), 422, "IDEMPOTENCY_KEY_REUSED");
    assertProblem(call(editor, "POST", "", null, newTrip(id, route, null)), 409, "ID_ALREADY_EXISTS");

    assertThat(call(owner, "DELETE", "/" + id, 1, "").statusCode()).isEqualTo(204);
    assertProblem(call(owner, "POST", "", null, key, newTrip(id, route, ana)), 409, "IDEMPOTENT_RESULT_GONE");
  }

  @Test
  void invalidTripsAreRejected() throws Exception {
    String valid = newTrip(UUID.randomUUID(), UUID.randomUUID(), null);
    for (String invalid : List.of(valid.replace("'EUR'", "0"), valid.replace("'EUR'", "''"),
        valid.replace("'EUR'", "'eur'"), valid.replace("'2027-04-10'", "'2027-04-10T10:00:00Z'"),
        valid.replace("'2027-04-10'", "20000"), valid.replace("'2027-04-10'", "'-2027-04-10'"),
        valid.replace("'membersMin':1", "'membersMin':0"), valid.replace("'membersMin':1", "'membersMin':null"),
        valid.replace("'membersMin':1,", ""), valid.replace("60000", "0"), valid.replace("60000", "9007199254740992"),
        valid.replace("60000", "1.5"), valid.replace("'Viaje de prueba'", "'   '"),
        valid.replace("'person'", "'PERSON'"), valid.replace("{'id'", "{'nuevo':1,'id'"))) {
      assertThat(invalid).isNotEqualTo(valid);
      assertProblem(call(owner, "POST", "", null, invalid), 400, "REQUEST_INVALID");
    }
    assertProblem(call(owner, "POST", "", null, valid.replace("'2027-04-16'", "'2027-04-09'")), 422,
        "TRIP_DEFINITION_INVALID");
    assertProblem(call(owner, "POST", "", null, valid.replace("'membersMin':1", "'membersMin':5")), 422,
        "TRIP_DEFINITION_INVALID");
    // La portada, la meta y el organizador pueden faltar.
    ok(call(owner, "POST", "", null, "{'id':'" + UUID.randomUUID() + "','definition':"
        + definition("Mínimo", null, null, 1, 1, "JPY") + ",'firstRouteId':'" + UUID.randomUUID() + "'}"));
  }

  @Test
  void theListOnlyHasMyTrips() throws Exception {
    Person person = person("Lía");
    List<String> mine = new ArrayList<>();
    for (int number = 0; number < 3; number++) {
      mine.add(createTrip(person, UUID.randomUUID()).toString());
    }
    join(trip, person, "viewer");
    mine.addFirst(trip.toString());
    List<String> found = new ArrayList<>();
    String cursor = null;
    do {
      JsonNode page = ok(get(person, "?limit=3" + (cursor == null ? "" : "&cursor=" + cursor)));
      page.get("items").forEach(item -> found.add(item.get("id").asString()));
      cursor = page.get("nextCursor").isNull() ? null : page.get("nextCursor").asString();
    } while (cursor != null);
    assertThat(found).containsExactlyElementsOf(mine);
    JsonNode first = ok(get(person, "?limit=1")).get("items").get(0);
    assertThat(first.get("myRole").asString()).isEqualTo("viewer");
    assertThat(first.get("activeMembers").asInt()).isEqualTo(1);
    assertThat(ok(get(person("Nadie"), "")).get("items").size()).isZero();
    assertProblem(get(person, "?limit=201"), 400, "REQUEST_INVALID");
  }

  @Test
  void theCoverComesFromItsFile() throws Exception {
    UUID file = UUID.randomUUID();
    execute("INSERT INTO file_object (trip_id, id, purpose, mime_type, size_bytes, object_key) VALUES (?, ?, 'cover',"
        + " 'image/png', 10, ?)", trip, file, "clave-" + file);
    execute("UPDATE trip SET cover_file_id = ? WHERE id = ?", file, trip);
    for (JsonNode found : List.of(ok(get(owner, "/" + trip)), ok(get(owner, "")).get("items").get(0))) {
      assertThat(found.get("cover").toString()).isEqualTo("{\"fileId\":\"" + file
          + "\",\"mimeType\":\"image/png\",\"sizeBytes\":10,\"status\":\"pending\"}");
    }
    // Otro cambio no la quita.
    assertThat(change("PUT", "/budget-goal", 1, "{'goal':null}").get("cover").isNull()).isFalse();
  }

  @Test
  void deletingATripLeavesNothingButItsTrace() throws Exception {
    UUID file = UUID.randomUUID();
    execute("INSERT INTO file_object (trip_id, id, purpose, mime_type, size_bytes, object_key) VALUES (?, ?, 'cover',"
        + " 'image/png', 10, ?)", trip, file, "clave-" + file);
    execute("UPDATE trip SET cover_file_id = ? WHERE id = ?", file, trip);
    change("PUT", "/groups/" + UUID.randomUUID(), 1, "{'name':'Solo','types':[],'memberIds':['" + ana + "']}");
    assertProblem(call(editor, "DELETE", "/" + trip, 2, ""), 403, "PERMISSION_DENIED");
    assertConflict(call(owner, "DELETE", "/" + trip, 1, ""), "Trip", trip, 2);
    assertThat(call(owner, "DELETE", "/" + trip, 2, "").statusCode()).isEqualTo(204);
    assertProblem(get(owner, "/" + trip), 404, "TRIP_NOT_FOUND");
    for (String table : List.of("trip_member", "trip_plan", "route", "booking_gate", "trip_membership", "file_object",
        "trip_group", "activity_log")) {
      assertThat(count("SELECT count(*) FROM " + table + " WHERE trip_id = ?", trip)).as(table).isZero();
    }
    assertThat(count("SELECT count(*) FROM file_deletion WHERE object_key = ? AND delete_after > now()"
        + " + interval '6 days'", "clave-" + file)).isOne();
    assertThat(count("SELECT count(*) FROM removal_log WHERE trip_id = ? AND kind = 'trip_deleted'", trip)).isOne();
    assertThat(audited("trip_deleted", "success", owner, trip, null)).isOne();
  }

  // --- Definición y meta

  @Test
  void changingTheCurrencyConvertsTheGoal() throws Exception {
    JsonNode changed = change("PUT", "/definition", 1, definition(" Otro ", null, null, 2, 5, "USD"));
    assertThat(changed.get("goalConversion").toString()).isEqualTo("{\"from\":{\"amountMinor\":60000,\"currency\":"
        + "\"EUR\"},\"to\":{\"amountMinor\":64800,\"currency\":\"USD\"},\"ratesVersion\":\"legacy-2026-11\"}");
    assertThat(changed.get("trip").get("version").asInt()).isEqualTo(2);
    assertThat(changed.get("trip").get("definition").get("title").asString()).isEqualTo("Otro");
    assertThat(changed.get("trip").get("budgetGoal").get("amount").get("amountMinor").asLong()).isEqualTo(64800);
    assertThat(change("PUT", "/definition", 2, definition("Otro", null, null, 2, 6, "USD")).get("goalConversion")
        .isNull()).isTrue();
    // Repetir lo mismo no cambia nada.
    assertThat(change("PUT", "/definition", 3, definition("Otro", null, null, 2, 6, "USD")).get("trip")
        .get("version").asInt()).isEqualTo(3);
    assertConflict(call(owner, "PUT", "/" + trip + "/definition", 1, definition("X", null, null, 1, 1, "EUR")),
        "Trip", trip, 3);
    assertProblem(call(owner, "PUT", "/" + trip + "/definition", null, definition("X", null, null, 1, 1, "EUR")),
        400, "PRECONDITION_REQUIRED");
  }

  @Test
  void anEditorOnlyTouchesTheGoal() throws Exception {
    JsonNode changed = ok(call(editor, "PUT", "/" + trip + "/budget-goal", 1,
        "{'goal':{'scope':'group','amount':{'amountMinor':1,'currency':'COP'}}}"));
    assertThat(changed.get("budgetGoal").get("scope").asString()).isEqualTo("group");
    // El permiso va antes que la versión y que las reglas del viaje.
    assertProblem(call(editor, "PUT", "/" + trip + "/definition", 9, definition("X", null, null, 3, 1, "EUR")), 403,
        "PERMISSION_DENIED");
    assertProblem(call(person("Fuera"), "PUT", "/" + trip + "/definition", 9,
        definition("X", null, null, 3, 1, "EUR")), 404, "TRIP_NOT_FOUND");
    assertThat(ok(call(editor, "PUT", "/" + trip + "/budget-goal", 2, "{'goal':null}")).get("budgetGoal").isNull())
        .isTrue();
    assertProblem(call(editor, "PUT", "/" + trip + "/budget-goal", 3, "{}"), 400, "REQUEST_INVALID");
  }

  // --- Integrantes

  @Test
  void membersAreAddedOnceAndInOrder() throws Exception {
    UUID id = UUID.randomUUID();
    UUID key = UUID.randomUUID();
    String member = "{'id':'" + id + "','name':' Bruno ','role':'guest'}";
    JsonNode added = ok(call(owner, "POST", "/" + trip + "/members", 1, key, member)).get("members").get(1);
    assertThat(added.get("name").asString()).isEqualTo("Bruno");
    assertThat(added.get("status").asString()).isEqualTo("confirmed");
    assertThat(added.get("color").asString()).isEqualTo("#fbbf24");
    assertThat(added.get("livesIn").toString()).isEqualTo("{\"kind\":\"none\"}");

    var repeated = call(owner, "POST", "/" + trip + "/members", 1, key, member);
    assertThat(ok(repeated).get("version").asInt()).isEqualTo(2);
    assertThat(repeated.headers().firstValue("Idempotency-Replayed")).hasValue("true");
    assertProblem(call(owner, "POST", "/" + trip + "/members", 1, key, member.replace("guest", "partner")), 422,
        "IDEMPOTENCY_KEY_REUSED");
    assertProblem(call(owner, "POST", "/" + trip + "/members", 2, member), 409, "ID_ALREADY_EXISTS");
    assertConflict(call(owner, "POST", "/" + trip + "/members", 1, member), "Trip", trip, 2);

    UUID third = add(2, "");
    change("DELETE", "/members/" + id, 3, "");
    assertProblem(call(owner, "POST", "/" + trip + "/members", 1, key, member), 409, "IDEMPOTENT_RESULT_GONE");
    UUID last = add(4, "");
    List<String> ids = new ArrayList<>();
    ok(get(owner, "/" + trip)).get("members").forEach(found -> ids.add(found.get("id").asString()));
    assertThat(ids).containsExactly(ana.toString(), third.toString(), last.toString());
  }

  @Test
  void optionalFieldsMayBeMissingButNotNull() throws Exception {
    for (String field : List.of("role", "status", "color", "livesIn", "itinerary", "personalData")) {
      var response = call(owner, "POST", "/" + trip + "/members", 1,
          "{'id':'" + UUID.randomUUID() + "','name':'Bruno','" + field + "':null}");
      assertThat(assertProblem(response, 400, "REQUEST_INVALID").get("errors").get(0).toString())
          .isEqualTo("{\"pointer\":\"/" + field + "\",\"code\":\"REQUIRED\"}");
    }
    for (String extra : List.of(",'color':'red'", ",'status':'inactive'", ",'livesIn':{'kind':'origin'}",
        ",'livesIn':{'kind':'none','originId':null}", ",'livesIn':{'kind':'destination','originId':'" + ana + "'}",
        ",'itinerary':{'joinStopId':null}", ",'role':1")) {
      assertProblem(call(owner, "POST", "/" + trip + "/members", 1,
          "{'id':'" + UUID.randomUUID() + "','name':'Bruno'" + extra + "}"), 400, "REQUEST_INVALID");
    }
  }

  @Test
  void aMemberChangesAndLeavesWithoutLosingHistory() throws Exception {
    UUID bruno = add(1, "");
    String update = "{'name':'Bruno B.','role':'partner','color':'#ABC','livesIn':{'kind':'destination'},'itinerary':"
        + "{'joinStopId':%s,'leaveStopId':null,'arrivalMode':'train','departureMode':null,'returnTo':''}}";
    assertProblem(call(owner, "PUT", "/" + trip + "/members/" + bruno, 2,
        update.formatted("'" + UUID.randomUUID() + "'")), 422, "REFERENCE_INVALID");
    JsonNode changed = change("PUT", "/members/" + bruno, 2, update.formatted("null")).get("members").get(1);
    assertThat(changed.get("itinerary").get("arrivalMode").asString()).isEqualTo("train");
    assertThat(change("POST", "/members/" + bruno + "/deactivate", 3, "").get("members").get(1).get("status")
        .asString()).isEqualTo("inactive");
    assertThat(change("POST", "/members/" + bruno + "/deactivate", 4, "").get("version").asInt()).isEqualTo(4);
    assertThat(audited("member_deactivated", "success", owner, trip, bruno)).isOne();
    assertThat(change("PUT", "/members/" + bruno + "/status", 4, "{'status':'pending'}").get("members").get(1)
        .get("status").asString()).isEqualTo("pending");
    assertProblem(call(owner, "PUT", "/" + trip + "/members/" + UUID.randomUUID() + "/status", 5,
        "{'status':'pending'}"), 404, "RESOURCE_NOT_FOUND");
  }

  @Test
  void removingAMemberForgetsItsAccountButNotItsAccess() throws Exception {
    UUID bruno = add(1, ",'personalData':{'birthDate':null,'document':'X-1','city':null,'country':null,"
        + "'phone':null,'email':null}");
    UUID origin = UUID.randomUUID();
    change("POST", "/origins", 2, "{'id':'" + origin + "','name':'Madrid','countryName':'España','point':null}");
    change("PUT", "/residents", 3, "{'residence':{'kind':'origin','originId':'" + origin + "'},'memberIds':['" + bruno
        + "']}");
    change("PUT", "/groups/" + UUID.randomUUID(), 4, "{'name':'Solo','types':['room'],'memberIds':['" + bruno + "']}");
    var invited = call(owner, "POST", "/" + trip + "/invitations", null,
        "{'id':'" + UUID.randomUUID() + "','role':'viewer','memberId':'" + bruno + "'}");
    assertThat(invited.statusCode()).as(invited.body()).isEqualTo(201);
    execute("UPDATE trip_membership SET member_id = ? WHERE trip_id = ? AND user_id = ?", bruno, trip, editor.id());
    Person proposed = person("Pau");
    join(trip, proposed, "viewer");
    execute("UPDATE trip_membership SET proposed_member_id = ? WHERE trip_id = ? AND user_id = ?", bruno, trip,
        proposed.id());

    JsonNode after = change("DELETE", "/members/" + bruno, 5, "");
    assertThat(after.get("members").size()).isOne();
    assertThat(after.get("groups").size()).isZero();
    assertThat(count("SELECT count(*) FROM trip_membership WHERE trip_id = ? AND version = 2 AND member_id IS NULL"
        + " AND proposed_member_id IS NULL", trip)).isEqualTo(2);
    assertThat(count("SELECT count(*) FROM trip_invitation WHERE trip_id = ? AND version = 2 AND member_id IS NULL"
        + " AND status = 'pending'", trip)).isOne();
    assertThat(count("SELECT count(*) FROM removal_log WHERE trip_id = ? AND member_id = ? AND kind IN"
        + " ('personal_data_deleted', 'member_unlinked')", trip, bruno)).isEqualTo(2);
    assertThat(audited("member_unlinked", "success", owner, trip, editor.id())).isOne();
    assertThat(ok(get(editor, "/" + trip)).get("myAccess").toString())
        .isEqualTo("{\"role\":\"editor\",\"memberId\":null}");
  }

  @Test
  void aMemberWithMoneyCannotBeRemoved() throws Exception {
    UUID bruno = add(1, "");
    execute("UPDATE trip_membership SET member_id = ? WHERE trip_id = ? AND user_id = ?", bruno, trip, editor.id());
    execute("INSERT INTO booking_item (trip_id, id, category, title, status, cost_minor, cost_currency, payer_kind,"
        + " payer_member_id, participants_mode, split_kind) VALUES (?, ?, 'food', 'Cena', 'paid', 1, 'EUR', 'member',"
        + " ?, 'auto', 'equal')", trip, UUID.randomUUID(), bruno);
    assertProblem(call(owner, "DELETE", "/" + trip + "/members/" + bruno, 2, ""), 409, "MEMBER_HAS_REFERENCES");
    // No queda nada a medias: la cuenta sigue vinculada.
    assertThat(ok(get(editor, "/" + trip)).get("myAccess").get("memberId").asString()).isEqualTo(bruno.toString());
    assertThat(count("SELECT count(*) FROM removal_log WHERE trip_id = ?", trip)).isZero();
  }

  // --- Grupos y orígenes

  @Test
  void groupsAreSavedAndMerged() throws Exception {
    UUID bruno = add(1, "");
    UUID first = UUID.randomUUID();
    String people = "'memberIds':['" + ana + "','" + bruno + "']}";
    JsonNode saved = change("PUT", "/groups/" + first, 2, "{'name':'Pareja','types':['couple']," + people);
    assertThat(saved.get("merged").asBoolean()).isFalse();
    JsonNode merged = change("PUT", "/groups/" + UUID.randomUUID(), 3, "{'name':'Doble','types':['room']," + people);
    assertThat(merged.get("merged").asBoolean()).isTrue();
    assertThat(merged.get("groupId").asString()).isEqualTo(first.toString());
    assertThat(merged.get("trip").get("groups").get(0).get("types").toString()).isEqualTo("[\"couple\",\"room\"]");
    JsonNode renamed = change("PUT", "/groups/" + first, 4,
        "{'name':'Sola','types':[],'memberIds':['" + ana + "']}").get("trip").get("groups").get(0);
    assertThat(renamed.get("types").toString()).isEqualTo("[\"group\"]");
    assertProblem(call(owner, "PUT", "/" + trip + "/groups/" + first, 5,
        "{'name':'Dos','types':[],'memberIds':['" + ana + "','" + ana + "']}"), 400, "REQUEST_INVALID");
    assertThat(change("DELETE", "/groups/" + first, 5, "").get("groups").size()).isZero();
    assertProblem(call(owner, "DELETE", "/" + trip + "/groups/" + first, 6, ""), 404, "RESOURCE_NOT_FOUND");
  }

  @Test
  void originsKeepResidentsAndPreferences() throws Exception {
    UUID madrid = UUID.randomUUID();
    String origin = "{'id':'%s','name':'%s','countryName':'','point':{'lat':40.4,'lon':-3.7}}";
    JsonNode added = change("POST", "/origins", 1, origin.formatted(madrid, "Madrid")).get("origins").get(0);
    assertThat(added.get("preferences").get("arrivalMode").isNull()).isTrue();
    assertProblem(call(owner, "POST", "/" + trip + "/origins", 2, origin.formatted(UUID.randomUUID(), " mádrid")),
        409, "ORIGIN_DUPLICATED");
    assertProblem(call(owner, "POST", "/" + trip + "/origins", 2,
        origin.formatted(UUID.randomUUID(), "Roma").replace("40.4", "91")), 400, "REQUEST_INVALID");
    JsonNode preferred = change("PUT", "/origins/" + madrid, 2, "{'preferences':{'joinStopId':null,'leaveStopId':null,"
        + "'arrivalMode':'train','departureMode':'bus'}}");
    assertThat(preferred.get("origins").get(0).get("preferences").get("departureMode").asString()).isEqualTo("bus");
    JsonNode settled = change("PUT", "/residents", 3,
        "{'residence':{'kind':'origin','originId':'" + madrid + "'},'memberIds':['" + ana + "']}");
    assertThat(settled.get("members").get(0).get("livesIn").get("originId").asString()).isEqualTo(madrid.toString());
    assertProblem(call(owner, "PUT", "/" + trip + "/residents", 4, "{'residence':{'kind':'none'},'memberIds':[]}"),
        400, "REQUEST_INVALID");
    JsonNode removed = change("DELETE", "/origins/" + madrid, 4, "");
    assertThat(removed.get("origins").size()).isZero();
    assertThat(removed.get("members").get(0).get("livesIn").get("kind").asString()).isEqualTo("none");
  }

  // --- Concurrencia e historial

  @Test
  void ofTwoEditsAtOnceOnlyOneWins() throws Exception {
    for (int round = 1; round <= 5; round++) {
      int version = round;
      int amount = round;
      List<Integer> statuses = Stream.of(owner, editor).parallel().map(person -> {
        try {
          return call(person, "PUT", "/" + trip + "/budget-goal", version, "{'goal':{'scope':'group','amount':"
              + "{'amountMinor':" + (person == owner ? amount : amount + 1000) + ",'currency':'EUR'}}}").statusCode();
        } catch (Exception failure) {
          throw new IllegalStateException(failure);
        }
      }).sorted().toList();
      assertThat(statuses).containsExactly(200, 409);
    }
  }

  @Test
  void theActivityHasTheLastFiftyAndNoNames() throws Exception {
    UUID bruno = add(1, "");
    for (int version = 2; version < 54; version++) {
      change("PUT", "/budget-goal", version,
          "{'goal':{'scope':'group','amount':{'amountMinor':" + version + ",'currency':'EUR'}}}");
    }
    change("PUT", "/members/" + bruno + "/status", 54, "{'status':'pending'}");
    JsonNode page = ok(get(editor, "/" + trip + "/activity?limit=30"));
    JsonNode last = page.get("items").get(0);
    assertThat(last.get("text").asString()).isEqualTo("{{m:" + bruno + "}} marcado como Pendiente");
    assertThat(last.get("category").asString()).isEqualTo("member");
    assertThat(last.get("actorUserId").asString()).isEqualTo(owner.id().toString());
    JsonNode rest = ok(get(editor, "/" + trip + "/activity?cursor=" + page.get("nextCursor").asString()));
    assertThat(rest.get("items").size()).isEqualTo(20);
    assertThat(rest.get("nextCursor").isNull()).isTrue();
    assertThat(page.toString() + rest).doesNotContain("Bruno");
    assertProblem(call(editor, "DELETE", "/" + trip + "/activity", null, ""), 403, "PERMISSION_DENIED");
    assertThat(call(owner, "DELETE", "/" + trip + "/activity", null, "").statusCode()).isEqualTo(204);
    assertThat(ok(get(editor, "/" + trip + "/activity")).get("items").size()).isZero();
  }
}

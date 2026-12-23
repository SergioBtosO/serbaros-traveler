package com.serbaros.traveler.bookings;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.platform.ApiTestBase;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import tools.jackson.databind.JsonNode;

@ExtendWith(OutputCaptureExtension.class)
class BookingsHttpTest extends ApiTestBase {

  private Person owner;
  private Person editor;
  private Person viewer;
  private UUID trip;
  private UUID ana;
  private UUID bea;

  @BeforeEach
  void newTrip() throws Exception {
    owner = person("Ana");
    editor = person("Edu");
    viewer = person("Vera");
    ana = UUID.randomUUID();
    trip = createTrip(owner, ana);
    join(trip, editor, "editor");
    join(trip, viewer, "viewer");
    bea = member(trip);
  }

  private String item(String changes) {
    String base = "{'category':'lodging','direction':'expense','title':'Hotel Prueba','status':'reserved','cost':"
        + "{'amountMinor':12000,'currency':'USD'},'payer':{'kind':'member','memberId':'" + ana + "'},'participants':"
        + "{'mode':'auto','memberIds':[]},'split':{'kind':'equal'},'startDate':'2027-04-10','endDate':'2027-04-12',"
        + "'location':'Centro','code':'LOC-1','url':'https://example.com/r?a=1','notes':''}";
    for (String change : changes.isEmpty() ? new String[0] : changes.split(";")) {
      String[] parts = change.split("=>");
      assertThat(base).contains(parts[0]);
      base = base.replace(parts[0], parts[1]);
    }
    return base;
  }

  private String path(String rest) {
    return "/" + trip + rest;
  }

  private JsonNode create(UUID id, String changes) throws Exception {
    return ok(call(editor, "POST", path("/booking-items"), null, "{'id':'" + id + "','item':" + item(changes) + "}"));
  }

  private JsonNode items() throws Exception {
    return ok(get(viewer, path("/booking-items"))).get("items");
  }

  private String lastNote() throws Exception {
    return ok(get(owner, path("/activity?limit=1"))).get("items").get(0).get("text").asString().replace('\u00a0', ' ');
  }

  private void addStop(int version, String name, double lat, double lon) throws Exception {
    String route = ok(get(owner, path("/plan"))).get("agendaRouteId").asString();
    ok(call(editor, "POST", path("/plan/routes/" + route + "/stops"), version, "{'id':'" + UUID.randomUUID()
        + "','place':{'name':'" + name + "','countryKey':null,'countryNameEs':'Italia','countryNameEn':'Italy','point':"
        + "{'lat':" + lat + ",'lon':" + lon + "}},'paint':{'color':'#10b981','category':'visited'},"
        + "'paintCountry':false,'nights':2}"));
  }

  @Test
  void anItemIsCreatedReadChangedAndDeleted() throws Exception {
    UUID id = UUID.randomUUID();
    UUID key = UUID.randomUUID();
    String body = "{'id':'" + id + "','item':" + item("") + "}";
    var response = call(editor, "POST", path("/booking-items"), null, key, body);
    JsonNode created = ok(response);
    assertThat(response.statusCode()).isEqualTo(201);
    assertThat(response.headers().firstValue("ETag")).hasValue("\"1\"");
    assertThat(created.get("participants").get("memberIds")).hasSize(2);
    assertThat(created.get("appliedRate").toString()).isEqualTo(
        "{\"tableVersion\":\"legacy-2026-11\",\"from\":\"USD\",\"to\":\"EUR\",\"rate\":\"100/108\"}");
    assertThat(lastNote()).isEqualTo("Nueva reserva/gasto: Hotel Prueba (120,00 US$)");

    var repeated = call(editor, "POST", path("/booking-items"), null, key, body);
    assertThat(ok(repeated)).isEqualTo(created);
    assertThat(repeated.headers().firstValue("Idempotency-Replayed")).hasValue("true");
    assertProblem(call(editor, "POST", path("/booking-items"), null, key, body.replace("Hotel", "Hostal")), 422,
        "IDEMPOTENCY_KEY_REUSED");
    assertProblem(call(editor, "POST", path("/booking-items"), null, body), 409, "ID_ALREADY_EXISTS");

    assertThat(ok(get(viewer, path("/booking-items/" + id)))).isEqualTo(created);
    String uneven = "'mode':'auto','memberIds':[]=>'mode':'manual','memberIds':['" + bea + "','" + ana + "'];"
        + "{'kind':'equal'}=>{'kind':'shares','entries':[{'memberId':'" + bea + "','shares':1.5},{'memberId':'" + ana
        + "','shares':2}]}";
    JsonNode edited = ok(call(editor, "PUT", path("/booking-items/" + id), 1, item(uneven)));
    assertThat(edited.get("version").asInt()).isEqualTo(2);
    assertThat(edited.get("split").get("entries").get(0).get("shares").asDouble()).isEqualTo(1.5);
    assertThat(lastNote()).isEqualTo("Reserva/gasto actualizado: Hotel Prueba");
    assertThat(ok(call(editor, "PUT", path("/booking-items/" + id), 2, item(uneven))).get("version").asInt())
        .isEqualTo(2);
    assertConflict(call(editor, "PUT", path("/booking-items/" + id), 1, item("")), "BookingItem", id, 2);
    assertThat(ok(call(editor, "PUT", path("/booking-items/" + id + "/status"), 2, "{'status':'paid'}"))
        .get("status").asString()).isEqualTo("paid");
    assertThat(lastNote()).isEqualTo("Estado de \"Hotel Prueba\" cambiado a Pagado");

    assertConflict(call(editor, "DELETE", path("/booking-items/" + id), 2, ""), "BookingItem", id, 3);
    assertThat(call(editor, "DELETE", path("/booking-items/" + id), 3, "").statusCode()).isEqualTo(204);
    assertThat(lastNote()).isEqualTo("Reserva eliminada: Hotel Prueba");
    assertProblem(get(viewer, path("/booking-items/" + id)), 404, "RESOURCE_NOT_FOUND");
    assertProblem(call(editor, "POST", path("/booking-items"), null, key, body), 409, "IDEMPOTENT_RESULT_GONE");
  }

  @Test
  void invalidItemsAreRejected() throws Exception {
    for (String change : List.of("'lodging'=>'hotel'", "12000=>-1", "12000=>1.5", "12000=>9007199254740992",
        "https://example.com/r?a=1=>javascript:alert(1)", "https://example.com/r?a=1=>https:nada",
        "'Hotel Prueba'=>' '", "'endDate':'2027-04-12'=>'endDate':'2027-02-30'",
        "{'kind':'equal'}=>{'kind':'equal','entries':[]}", "{'kind':'equal'}=>{'kind':'shares'}",
        "{'kind':'member','memberId':'" + ana + "'}=>{'kind':'fund','memberId':'" + ana + "'}",
        "{'kind':'member','memberId':'" + ana + "'}=>{'kind':'member'}",
        "{'kind':'equal'}=>{'kind':'shares','entries':[{'memberId':'" + ana + "','shares':0.005}]}",
        "{'kind':'equal'}=>{'kind':'shares','entries':[{'memberId':'" + ana + "','shares':1.005}]}",
        "{'kind':'equal'}=>{'kind':'exact','entries':[{'memberId':'" + ana + "','shares':1}]}",
        "'notes':''=>'notes':'','appliedRate':null")) {
      assertProblem(call(editor, "POST", path("/booking-items"), null,
          "{'id':'" + UUID.randomUUID() + "','item':" + item(change) + "}"), 400, "REQUEST_INVALID");
    }
    Map<String, String> rules = Map.of("'startDate':'2027-04-10'=>'startDate':'2027-04-13'", "BOOKING_DATES_INVALID",
        "'memberIds':[]=>'memberIds':['" + UUID.randomUUID() + "']", "REFERENCE_INVALID",
        "{'kind':'equal'}=>{'kind':'exact','entries':[{'memberId':'" + ana + "','amountMinor':1}]}",
        "BOOKING_SPLIT_INVALID");
    for (var rule : rules.entrySet()) {
      assertProblem(call(editor, "POST", path("/booking-items"), null,
          "{'id':'" + UUID.randomUUID() + "','item':" + item(rule.getKey()) + "}"), 422, rule.getValue());
    }
    assertProblem(call(editor, "POST", path("/booking-items"), null, "{'id':'" + UUID.randomUUID() + "','item':"
        + item("") + ",'routeStopRef':'" + UUID.randomUUID() + "'}"), 422, "REFERENCE_INVALID");
    execute("UPDATE trip_member SET status = 'inactive' WHERE trip_id = ? AND id = ?", trip, bea);
    assertProblem(call(editor, "POST", path("/booking-items"), null, "{'id':'" + UUID.randomUUID() + "','item':"
        + item("'memberIds':[]=>'memberIds':['" + bea + "']") + "}"), 422, "BOOKING_PARTICIPANT_INACTIVE");
    assertThat(items()).isEmpty();
  }

  @Test
  void aQuickExpenseIsReservedAndManual() throws Exception {
    String expense = "{'id':'" + UUID.randomUUID() + "','category':'food','direction':'income','title':'Devolución',"
        + "'amount':{'amountMinor':500,'currency':'EUR'},'payer':{'kind':'fund'},'participantIds':['" + bea
        + "'],'split':{'kind':'equal'},'date':'2027-04-11','notes':'x'}";
    JsonNode created = ok(call(editor, "POST", path("/expenses"), null, expense));
    assertThat(created.get("status").asString()).isEqualTo("reserved");
    assertThat(created.get("participants").get("mode").asString()).isEqualTo("manual");
    assertThat(created.get("payer").toString()).isEqualTo("{\"kind\":\"fund\"}");
    assertThat(created.get("startDate").asString()).isEqualTo("2027-04-11");
    assertThat(lastNote()).isEqualTo("Nuevo ingreso/devolución: Devolución (5,00 €)");
    for (String invalid : List.of(expense.replace("'fund'", "'none'"), expense.replace("500", "0"),
        expense.replace("['" + bea + "']", "[]"))) {
      assertProblem(call(editor, "POST", path("/expenses"), null, invalid), 400, "REQUEST_INVALID");
    }
  }

  @Test
  void theListGoesInOrderAndByPages() throws Exception {
    List<String> ids = new ArrayList<>();
    for (int index = 0; index < 5; index++) {
      UUID id = UUID.randomUUID();
      create(id, "");
      ids.add(id.toString());
    }
    List<String> seen = new ArrayList<>();
    String cursor = "";
    do {
      JsonNode page = ok(get(viewer, path("/booking-items?limit=2" + cursor)));
      page.get("items").forEach(item -> seen.add(item.get("id").asString()));
      cursor = page.get("nextCursor").isNull() ? null : "&cursor=" + page.get("nextCursor").asString();
    } while (cursor != null);
    assertThat(seen).isEqualTo(ids);
    assertProblem(get(viewer, path("/booking-items?cursor=nada")), 400, "REQUEST_INVALID");
  }

  @Test
  void approvingBringsTheItemsOfTheRouteOnce() throws Exception {
    addStop(1, "Roma", 41.9028, 12.4964);
    addStop(2, "Milán", 45.4642, 9.19);
    var response = call(owner, "POST", path("/booking-gate/approve"), 1, "");
    JsonNode approved = ok(response);
    assertThat(response.statusCode()).isEqualTo(200);
    assertThat(approved.get("sync").toString()).isEqualTo("{\"added\":3,\"recalculated\":0,\"removed\":0}");
    assertThat(approved.get("gate").get("approved").asBoolean()).isTrue();
    assertThat(approved.get("gate").get("budgetApproved").asBoolean()).isTrue();
    assertThat(lastNote()).isEqualTo("Viaje aprobado e iniciada la fase de reservas");
    assertThat(audited("booking_gate_approved", "success", owner, trip, null)).isOne();

    JsonNode items = items();
    assertThat(items).hasSize(3);
    assertThat(items.get(0).get("title").asString()).isEqualTo("Alojamiento en Roma (2 noches)");
    assertThat(items.get(0).get("notes").asString()).isEqualTo("Generado desde la ruta (2 noches · 2 personas)");
    assertThat(items.get(0).get("appliedRate").isNull()).isTrue();
    assertThat(items.get(0).get("payer").get("memberId").asString()).isEqualTo(ana.toString());
    assertThat(items.get(1).get("source").get("kind").asString()).isEqualTo("leg");

    JsonNode again = ok(call(owner, "POST", path("/booking-gate/approve"), 2, ""));
    assertThat(again.get("gate").get("version").asInt()).isEqualTo(2);
    assertThat(again.get("sync").get("added").asInt()).isZero();
    assertThat(ok(call(editor, "POST", path("/booking-items/sync-from-route"), null, "{'addMissing':true}")).toString())
        .isEqualTo("{\"added\":0,\"recalculated\":0,\"removed\":0}");

    // Otra persona se une: las pendientes sin tocar se recalculan; la que se borró vuelve solo si se pide.
    ok(call(editor, "PUT", path("/booking-items/" + items.get(1).get("id").asString() + "/status"), 1,
        "{'status':'reserved'}"));
    assertThat(call(editor, "DELETE", path("/booking-items/" + items.get(2).get("id").asString()), 1, "").statusCode())
        .isEqualTo(204);
    member(trip);
    assertThat(ok(call(editor, "POST", path("/booking-items/sync-from-route"), null, "{'addMissing':false}"))
        .toString()).isEqualTo("{\"added\":0,\"recalculated\":1,\"removed\":0}");
    assertThat(ok(call(editor, "POST", path("/booking-items/sync-from-route"), null, "{'addMissing':true}"))
        .get("added").asInt()).isOne();
    assertThat(lastNote()).isEqualTo("1 reservas sincronizadas desde la ruta");
    JsonNode reopened = ok(call(owner, "POST", path("/booking-gate/reopen"), 2, ""));
    assertThat(reopened.get("approved").asBoolean()).isFalse();
    assertThat(reopened.get("routeApproved").asBoolean()).isTrue();
    assertThat(audited("booking_gate_reopened", "success", owner, trip, null)).isOne();
    assertThat(items()).hasSize(3);
  }

  @Test
  void theGateNeedsDatesAndTheSyncARoute() throws Exception {
    assertProblem(call(editor, "POST", path("/booking-items/sync-from-route"), null, "{'addMissing':true}"), 409,
        "BOOKING_NO_ROUTE");
    assertThat(ok(call(editor, "POST", path("/booking-items/sync-from-route"), null, "{'addMissing':false}"))
        .get("removed").asInt()).isZero();
    ok(call(owner, "PUT", path("/definition"), 1, definition("Viaje", null, null, 1, 4, "EUR")));
    assertProblem(call(owner, "POST", path("/booking-gate/approve"), 1, ""), 409, "BOOKING_DATES_REQUIRED");
    assertProblem(call(editor, "POST", path("/booking-gate/approve"), 1, ""), 403, "PERMISSION_DENIED");
    assertConflict(call(owner, "POST", path("/booking-gate/reopen"), 7, ""), "BookingGate", trip, 1);
  }

  @Test
  void checksAndTasksOfTheGate() throws Exception {
    JsonNode gate = ok(call(owner, "PUT", path("/booking-gate/checks/routeApproved"), 1, "{'value':true}"));
    assertThat(gate.get("routeApproved").asBoolean()).isTrue();
    assertThat(gate.get("checklist")).hasSize(4);
    assertThat(ok(call(owner, "PUT", path("/booking-gate/checks/routeApproved"), 2, "{'value':true}")).get("version")
        .asInt()).isEqualTo(2);
    assertProblem(call(owner, "PUT", path("/booking-gate/checks/otra"), 2, "{'value':true}"), 400, "REQUEST_INVALID");

    UUID key = UUID.randomUUID();
    String task = "{'id':'mia-1','text':' Comprar  mapa '}";
    JsonNode added = ok(call(editor, "POST", path("/booking-gate/checklist"), 2, key, task));
    assertThat(added.get("checklist").get(4).toString())
        .isEqualTo("{\"id\":\"mia-1\",\"text\":\"Comprar mapa\",\"done\":false}");
    var repeated = call(editor, "POST", path("/booking-gate/checklist"), 2, key, task);
    assertThat(ok(repeated)).isEqualTo(added);
    assertThat(repeated.headers().firstValue("Idempotency-Replayed")).hasValue("true");
    assertProblem(call(editor, "POST", path("/booking-gate/checklist"), 3, task), 409, "ID_ALREADY_EXISTS");
    assertThat(ok(call(editor, "PUT", path("/booking-gate/checklist/chk_2"), 3, "{'done':true}")).get("checklist")
        .get(1).get("done").asBoolean()).isTrue();
    assertThat(ok(call(editor, "DELETE", path("/booking-gate/checklist/chk_1"), 4, "")).get("checklist")).hasSize(4);
    ok(call(editor, "DELETE", path("/booking-gate/checklist/mia-1"), 5, ""));
    assertProblem(call(editor, "PUT", path("/booking-gate/checklist/chk_1"), 6, "{'done':true}"), 404,
        "RESOURCE_NOT_FOUND");
    assertProblem(call(editor, "POST", path("/booking-gate/checklist"), 2, key, task), 409, "IDEMPOTENT_RESULT_GONE");
    assertProblem(call(editor, "POST", path("/booking-gate/checklist"), 6, task.replace("mia-1", "a b")), 400,
        "REQUEST_INVALID");
  }

  @Test
  void theSameKeyAtOnceCreatesOneItem() throws Exception {
    for (int round = 0; round < 5; round++) {
      UUID key = UUID.randomUUID();
      String body = "{'id':'" + UUID.randomUUID() + "','item':" + item("") + "}";
      List<Integer> statuses = Stream.of(1, 2, 3).parallel().map(attempt -> {
        try {
          return call(editor, "POST", path("/booking-items"), null, key, body).statusCode();
        } catch (Exception failure) {
          throw new IllegalStateException(failure);
        }
      }).toList();
      assertThat(statuses).containsOnly(201);
    }
    assertThat(items()).hasSize(5);
  }

  @Test
  void deletingAnItemSchedulesItsReceipt() throws Exception {
    UUID id = UUID.randomUUID();
    create(id, "");
    create(UUID.randomUUID(), "");
    UUID file = receipt("booking_item", id);
    assertThat(ok(get(viewer, path("/booking-items/" + id))).get("receipt").get("fileId").asString())
        .isEqualTo(file.toString());
    assertThat(items().get(0).get("receiptName").asString()).isEqualTo("recibo.pdf");
    assertThat(call(editor, "DELETE", path("/booking-items/" + id), 1, "").statusCode()).isEqualTo(204);
    assertThat(count("SELECT count(*) FROM file_object WHERE id = ?", file)).isZero();
    assertThat(count("SELECT count(*) FROM file_deletion WHERE object_key = ?", "trips/" + file)).isOne();
  }

  private UUID receipt(String table, UUID id) throws Exception {
    UUID file = UUID.randomUUID();
    file(trip, file, owner);
    execute("UPDATE " + table + " SET receipt_file_id = ?, receipt_name = 'recibo.pdf' WHERE trip_id = ? AND id = ?",
        file, trip, id);
    return file;
  }

  @Test
  void aTripHasAtMostTwoThousandItems() throws Exception {
    addStop(1, "Roma", 41.9028, 12.4964);
    execute("INSERT INTO booking_item (trip_id, id, category, title, status, cost_minor, cost_currency, payer_kind,"
        + " participants_mode, split_kind) SELECT ?, uuidv7(), 'food', 'Cena', 'pending', 100, 'EUR', 'none', 'auto',"
        + " 'equal' FROM generate_series(1, 2000)", trip);
    assertProblem(call(editor, "POST", path("/booking-items"), null,
        "{'id':'" + UUID.randomUUID() + "','item':" + item("") + "}"), 409, "COLLECTION_LIMIT_REACHED");
    assertProblem(call(editor, "POST", path("/booking-items/sync-from-route"), null, "{'addMissing':true}"), 409,
        "COLLECTION_LIMIT_REACHED");
    ok(get(viewer, path("/balance")));
    // Aprobar no genera nada si ya hay partidas.
    assertThat(ok(call(owner, "POST", path("/booking-gate/approve"), 1, "")).get("sync").get("added").asInt()).isZero();
    assertThat(count("SELECT count(*) FROM booking_item WHERE trip_id = ?", trip)).isEqualTo(2000);
  }

  /** El localizador da acceso a la reserva: no sale en registros, errores ni bitácora. */
  @Test
  void theBookingCodeStaysOnlyInItsItem(CapturedOutput output) throws Exception {
    String secret = "LOC-SINTETICO-9917";
    UUID id = UUID.randomUUID();
    assertThat(create(id, "LOC-1=>" + secret).get("code").asString()).isEqualTo(secret);
    for (String broken : List.of("'lodging'=>'" + secret + "';LOC-1=>" + secret, "12000=>-1;LOC-1=>" + secret,
        "https://example.com/r?a=1=>javascript:" + secret)) {
      assertThat(call(editor, "PUT", path("/booking-items/" + id), 1, item(broken)).body()).doesNotContain(secret);
    }
    assertThat(get(editor, path("/booking-items?cursor=" + secret)).body()).doesNotContain(secret);
    assertThat(call(editor, "DELETE", path("/booking-items/" + id), 1, "").statusCode()).isEqualTo(204);
    assertThat(ok(get(owner, path("/activity"))).toString()).doesNotContain(secret);
    assertThat(output.getAll()).contains("booking-items").doesNotContain(secret);
  }
}

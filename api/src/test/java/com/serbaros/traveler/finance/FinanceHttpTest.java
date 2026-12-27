package com.serbaros.traveler.finance;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.platform.ApiTestBase;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

class FinanceHttpTest extends ApiTestBase {

  private Person owner;
  private Person editor;
  private UUID trip;
  private UUID ana;
  private UUID bea;

  @BeforeEach
  void newTrip() throws Exception {
    owner = person("Ana");
    editor = person("Edu");
    ana = UUID.randomUUID();
    trip = createTrip(owner, ana);
    join(trip, editor, "editor");
    bea = member(trip);
  }

  private String path(String rest) {
    return "/" + trip + rest;
  }

  private void approveRoute() throws Exception {
    execute("UPDATE booking_gate SET route_approved = true WHERE trip_id = ?", trip);
  }

  private UUID expense(long cents, String currency, String payer) throws Exception {
    UUID id = UUID.randomUUID();
    ok(call(editor, "POST", path("/expenses"), null, "{'id':'" + id + "','category':'food','direction':'expense',"
        + "'title':'Cena','amount':{'amountMinor':" + cents + ",'currency':'" + currency + "'},'payer':" + payer
        + ",'participantIds':['" + ana + "','" + bea + "'],'split':{'kind':'equal'},'date':null,'notes':''}"));
    return id;
  }

  private String by(UUID member) {
    return "{'kind':'member','memberId':'" + member + "'}";
  }

  private JsonNode balance() throws Exception {
    return ok(get(editor, path("/balance")));
  }

  private String revision() throws Exception {
    return balance().get("balanceRevision").asString();
  }

  private String payment(UUID id, String revision, long cents) {
    return "{'id':'" + id + "','balanceRevision':'" + revision + "','from':'" + bea + "','to':'" + ana + "','amount':"
        + "{'amountMinor':" + cents + ",'currency':'EUR'},'type':'full','date':'2027-04-12','method':'Bizum / Nequi',"
        + "'notes':' gracias '}";
  }

  private String contribution(UUID id, UUID member, long cents, String currency) {
    return "{'id':'" + id + "','memberId':'" + member + "','amount':{'amountMinor':" + cents + ",'currency':'" + currency
        + "'},'date':'2027-04-01','method':'Efectivo','notes':''}";
  }

  /** Con {@code If-None-Match: *} si no hay versión. */
  private HttpResponse<String> write(Person person, String method, String path, Integer version, String body)
      throws Exception {
    if (version != null) {
      return call(person, method, path(path), version, body);
    }
    return checked(method, path(path), json(as(person, "/api/v1/trips" + path(path)).header("If-None-Match", "*")
        .header("Idempotency-Key", UUID.randomUUID().toString()), method, body.replace('\'', '"')));
  }

  private String lastNote() throws Exception {
    return ok(get(owner, path("/activity?limit=1"))).get("items").get(0).get("text").asString().replace('\u00a0', ' ');
  }

  private static long minor(JsonNode money) {
    return money.get("amountMinor").asLong();
  }

  @Test
  void aDebtIsSeenPaidAndUndone() throws Exception {
    assertThat(balance().get("settled").asBoolean()).isTrue();
    expense(9001, "EUR", by(ana));
    JsonNode owed = balance();
    assertThat(minor(owed.get("balances").get(0).get("net"))).isEqualTo(4500);
    JsonNode transfer = owed.get("simplified").get(0);
    assertThat(transfer.get("from").asString()).isEqualTo(bea.toString());
    assertThat(minor(transfer.get("amount"))).isEqualTo(4500);
    assertThat(owed.get("canRegisterPayment").asBoolean()).isFalse();
    String revision = owed.get("balanceRevision").asString();
    UUID id = UUID.randomUUID();
    assertProblem(call(editor, "POST", path("/payments"), null, payment(id, revision, 4500)), 409,
        "ROUTE_NOT_APPROVED");
    approveRoute();
    assertThat(balance().get("canRegisterPayment").asBoolean()).isTrue();

    UUID key = UUID.randomUUID();
    var response = call(editor, "POST", path("/payments"), null, key, payment(id, revision, 4500));
    JsonNode paid = ok(response);
    assertThat(response.headers().firstValue("ETag")).hasValue("\"1\"");
    assertThat(paid.get("notes").asString()).isEqualTo("gracias");
    assertThat(paid.get("recordedByMe").asBoolean()).isTrue();
    assertThat(lastNote()).isEqualTo("Pago registrado: {{m:" + bea + "}} → {{m:" + ana + "}}");
    assertThat(audited("payment_created", "success", editor, trip, id)).isOne();
    assertThat(balance().get("settled").asBoolean()).isTrue();
    var repeated = call(editor, "POST", path("/payments"), null, key, payment(id, revision, 4500));
    assertThat(ok(repeated)).isEqualTo(paid);
    assertThat(repeated.headers().firstValue("Idempotency-Replayed")).hasValue("true");
    // Quien vio la deuda antes no la paga otra vez.
    assertProblem(call(owner, "POST", path("/payments"), null, payment(UUID.randomUUID(), revision, 4500)), 409,
        "BALANCE_CHANGED");

    assertThat(ok(get(owner, path("/payments/" + id))).get("recordedByMe").asBoolean()).isFalse();
    assertConflict(call(editor, "DELETE", path("/payments/" + id), 2, ""), "Payment", id, 1);
    assertThat(call(editor, "DELETE", path("/payments/" + id), 1, "").statusCode()).isEqualTo(204);
    assertThat(lastNote()).isEqualTo("Pago eliminado: {{m:" + bea + "}} → {{m:" + ana + "}}");
    assertThat(audited("payment_deleted", "success", editor, trip, id)).isOne();
    assertThat(revision()).isEqualTo(revision);
    assertProblem(call(editor, "POST", path("/payments"), null, key, payment(id, revision, 4500)), 409,
        "IDEMPOTENT_RESULT_GONE");
  }

  /** Con el pago y con el recibo ya subido, o nada. */
  @Test
  void aPaymentKeepsItsReceipt() throws Exception {
    approveRoute();
    expense(9000, "EUR", by(ana));
    UUID file = UUID.randomUUID();
    file(trip, file, editor);
    UUID id = UUID.randomUUID();
    String body = payment(id, revision(), 100).replace("'notes'",
        "'receiptFileId':'" + file + "','receiptName':' pago.pdf ','notes'");
    assertProblem(call(editor, "POST", path("/payments"), null, body), 422, "FILE_NOT_ALLOWED");
    execute("UPDATE file_object SET purpose = 'payment-receipt' WHERE id = ?", file);
    JsonNode paid = ok(call(editor, "POST", path("/payments"), null, body));
    assertThat(paid.at("/receipt/fileId").asString()).isEqualTo(file.toString());
    assertThat(paid.get("receiptName").asString()).isEqualTo("pago.pdf");
    assertThat(ok(get(owner, path("/payments/" + id))).get("receipt")).isEqualTo(paid.get("receipt"));
    assertThat(call(editor, "DELETE", path("/payments/" + id), 1, "").statusCode()).isEqualTo(204);
    assertThat(count("SELECT count(*) FROM file_deletion WHERE object_key = ?", "trips/" + file)).isOne();
  }

  @Test
  void invalidPaymentsAreRejected() throws Exception {
    approveRoute();
    String valid = payment(UUID.randomUUID(), revision(), 100);
    assertProblem(call(editor, "POST", path("/payments"), null, valid.replace("'from':'" + bea, "'from':'" + ana)), 422,
        "PAYMENT_SAME_MEMBER");
    assertProblem(call(editor, "POST", path("/payments"), null,
        valid.replace("'from':'" + bea, "'from':'" + UUID.randomUUID())), 422, "REFERENCE_INVALID");
    assertProblem(call(editor, "POST", path("/payments"), null,
        valid.replace("}'", "").replace("'notes'", "'receiptFileId':'" + UUID.randomUUID() + "','notes'")), 422,
        "REFERENCE_INVALID");
    for (String invalid : List.of(valid.replace("Bizum / Nequi", "Cheque"), valid.replace(":100,", ":0,"),
        valid.replace("'full'", "'half'"), valid.replace("'2027-04-12'", "null"))) {
      assertProblem(call(editor, "POST", path("/payments"), null, invalid), 400, "REQUEST_INVALID");
    }
    execute("DELETE FROM trip_member WHERE trip_id = ? AND id = ?", trip, bea);
    assertProblem(call(editor, "POST", path("/payments"), null,
        payment(UUID.randomUUID(), revision(), 100)), 409, "PAYMENT_NEEDS_TWO_MEMBERS");
  }

  @Test
  void twoPeopleDoNotPayTheSameDebt() throws Exception {
    expense(10000, "EUR", by(ana));
    approveRoute();
    for (int round = 1; round <= 5; round++) {
      String revision = revision();
      List<Integer> statuses = Stream.of(owner, editor).parallel().map(person -> {
        try {
          return call(person, "POST", path("/payments"), null, payment(UUID.randomUUID(), revision, 5000)).statusCode();
        } catch (Exception failure) {
          throw new IllegalStateException(failure);
        }
      }).sorted().toList();
      assertThat(statuses).containsExactly(201, 409);
      assertThat(count("SELECT count(*) FROM payment WHERE trip_id = ?", trip)).isEqualTo(round);
    }
  }

  @Test
  void repeatingAContributionAnswersEvenIfTheFundMovedOn() throws Exception {
    approveRoute();
    UUID id = UUID.randomUUID();
    UUID key = UUID.randomUUID();
    assertThat(ok(firstContribution(key, id)).get("version").asInt()).isEqualTo(1);
    ok(write(owner, "POST", "/common-fund/contributions", 1, contribution(UUID.randomUUID(), bea, 200, "EUR")));
    var repeated = firstContribution(key, id);
    assertThat(repeated.statusCode()).isEqualTo(201);
    assertThat(repeated.headers().firstValue("Idempotency-Replayed")).hasValue("true");
    assertThat(ok(repeated).get("version").asInt()).isEqualTo(2);
    assertThat(ok(repeated).get("contributions")).hasSize(2);
    ok(call(editor, "DELETE", path("/common-fund/contributions/" + id), 2, ""));
    assertProblem(firstContribution(key, id), 409, "IDEMPOTENT_RESULT_GONE");
  }

  private HttpResponse<String> firstContribution(UUID key, UUID id) throws Exception {
    String path = path("/common-fund/contributions");
    return checked("POST", path, json(as(editor, "/api/v1/trips" + path).header("If-None-Match", "*")
        .header("Idempotency-Key", key.toString()), "POST", contribution(id, ana, 100, "EUR").replace('\'', '"')));
  }

  @Test
  void ofTwoFirstContributionsAtOnceOnlyOneOpensTheFund() throws Exception {
    approveRoute();
    List<Integer> statuses = Stream.of(owner, editor).parallel().map(person -> {
      try {
        return write(person, "POST", "/common-fund/contributions", null,
            contribution(UUID.randomUUID(), ana, 100, "EUR")).statusCode();
      } catch (Exception failure) {
        throw new IllegalStateException(failure);
      }
    }).sorted().toList();
    assertThat(statuses).containsExactly(201, 409);
    assertThat(count("SELECT count(*) FROM fund_contribution WHERE trip_id = ?", trip)).isOne();
  }

  @Test
  void anExpenseAtTheSameTimeEitherCountsOrStopsThePayment() throws Exception {
    approveRoute();
    for (int round = 0; round < 5; round++) {
      String revision = revision();
      long before = count("SELECT count(*) FROM payment WHERE trip_id = ?", trip);
      List<Integer> statuses = Stream.of(true, false).parallel().map(pays -> {
        try {
          if (pays) {
            return call(editor, "POST", path("/payments"), null, payment(UUID.randomUUID(), revision, 100)).statusCode();
          }
          expense(200, "EUR", by(ana));
          return 0;
        } catch (Exception failure) {
          throw new IllegalStateException(failure);
        }
      }).toList();
      assertThat(statuses.getFirst()).isIn(201, 409);
      assertThat(count("SELECT count(*) FROM payment WHERE trip_id = ?", trip) - before)
          .isEqualTo(statuses.getFirst() == 201 ? 1 : 0);
    }
  }

  @Test
  void anEditorOnlyDeletesWhatTheyRecorded() throws Exception {
    approveRoute();
    UUID id = UUID.randomUUID();
    ok(call(owner, "POST", path("/payments"), null, payment(id, revision(), 100)));
    assertProblem(call(editor, "DELETE", path("/payments/" + id), 1, ""), 403, "PERMISSION_DENIED");
    assertThat(audited("money_delete", "denied", editor, trip, null)).isOne();
    assertProblem(call(editor, "DELETE", path("/payments/" + UUID.randomUUID()), 1, ""), 404, "RESOURCE_NOT_FOUND");
    UUID mine = UUID.randomUUID();
    ok(write(owner, "POST", "/common-fund/contributions", null, contribution(mine, ana, 100, "EUR")));
    assertProblem(call(editor, "DELETE", path("/common-fund/contributions/" + mine), 1, ""), 403, "PERMISSION_DENIED");
    // Si no consta quién lo registró, solo un propietario.
    execute("UPDATE payment SET created_by = NULL WHERE trip_id = ?", trip);
    assertProblem(call(editor, "DELETE", path("/payments/" + id), 1, ""), 403, "PERMISSION_DENIED");
    assertThat(call(owner, "DELETE", path("/payments/" + id), 1, "").statusCode()).isEqualTo(204);
  }

  @Test
  void paymentsGoFromTheNewestToTheOldest() throws Exception {
    approveRoute();
    List<String> ids = new ArrayList<>();
    for (int index = 0; index < 3; index++) {
      UUID id = UUID.randomUUID();
      ok(call(editor, "POST", path("/payments"), null, payment(id, revision(), 100 + index)));
      ids.addFirst(id.toString());
    }
    JsonNode page = ok(get(owner, path("/payments?limit=2")));
    JsonNode rest = ok(get(owner, path("/payments?limit=2&cursor=" + page.get("nextCursor").asString())));
    List<String> seen = new ArrayList<>();
    page.get("items").forEach(item -> seen.add(item.get("id").asString()));
    rest.get("items").forEach(item -> seen.add(item.get("id").asString()));
    assertThat(seen).isEqualTo(ids);
    assertThat(rest.get("nextCursor").isNull()).isTrue();
  }

  @Test
  void theFundFromTheFirstContributionToTheDeficit() throws Exception {
    JsonNode empty = ok(get(editor, path("/common-fund")));
    assertThat(empty.get("version").isNull()).isTrue();
    UUID first = UUID.randomUUID();
    assertProblem(write(editor, "POST", "/common-fund/contributions", null, contribution(first, ana, 6000, "EUR")), 409,
        "ROUTE_NOT_APPROVED");
    approveRoute();
    JsonNode fund = ok(write(editor, "POST", "/common-fund/contributions", null, contribution(first, ana, 6000, "EUR")));
    assertThat(fund.get("version").asInt()).isEqualTo(1);
    assertThat(lastNote()).isEqualTo("Aporte al fondo común: {{m:" + ana + "}} (+60,00 €)");
    assertThat(audited("contribution_created", "success", editor, trip, first)).isOne();
    assertConflict(write(editor, "POST", "/common-fund/contributions", null,
        contribution(UUID.randomUUID(), bea, 1, "EUR")), "CommonFund", trip, 1);
    ok(write(editor, "POST", "/common-fund/contributions", 1, contribution(UUID.randomUUID(), bea, 4320, "USD")));

    assertProblem(settle(revision(), 2, "{'kind':'pending-shares'}"), 409, "FUND_NO_DEFICIT");
    expense(13000, "EUR", "{'kind':'fund'}");
    fund = ok(get(editor, path("/common-fund")));
    assertThat(minor(fund.get("contributed"))).isEqualTo(10000);
    assertThat(minor(fund.get("balance"))).isEqualTo(-3000);
    assertThat(minor(fund.get("positions").get(0).get("refundShare"))).isEqualTo(-1800);
    String revision = revision();
    assertProblem(settle("x".repeat(43), 2, "{'kind':'pending-shares'}"), 409, "BALANCE_CHANGED");
    JsonNode net = balance().get("balances");
    JsonNode settled = ok(settle(revision, 2, "{'kind':'pending-shares'}"));
    assertThat(settled.get("contributions")).hasSize(4);
    assertThat(minor(settled.get("pending"))).isEqualTo(3000);
    assertThat(minor(settled.get("balance"))).isZero();
    assertThat(net(balance().get("balances"))).isEqualTo(net(net));
    assertThat(lastNote()).isEqualTo("Reintegro del déficit del fondo pendiente de los aportantes");

    String share = settled.get("contributions").get(2).get("id").asString();
    JsonNode confirmed = ok(call(editor, "POST", path("/common-fund/contributions/" + share + "/confirm"), 3, ""));
    assertThat(confirmed.get("contributions").get(2).get("status").asString()).isEqualTo("paid");
    assertThat(lastNote()).isEqualTo("Reintegro al fondo común hecho: {{m:" + ana + "}}");
    assertProblem(call(editor, "POST", path("/common-fund/contributions/" + share + "/confirm"), 4, ""), 409,
        "CONTRIBUTION_NOT_PENDING");
    JsonNode less = ok(call(editor, "DELETE", path("/common-fund/contributions/" + first), 4, ""));
    assertThat(less.get("contributions")).hasSize(3);
    assertThat(less.get("contributions").get(0).get("memberId").asString()).isEqualTo(bea.toString());
    assertThat(lastNote()).isEqualTo("Aporte eliminado del fondo común: {{m:" + ana + "}} (60,00 €)");
  }

  private static List<Long> net(JsonNode balances) {
    List<Long> nets = new ArrayList<>();
    balances.forEach(balance -> nets.add(minor(balance.get("net"))));
    return nets;
  }

  private HttpResponse<String> settle(String revision, Integer version, String mode) throws Exception {
    return write(owner, "POST", "/common-fund/settle-deficit", version,
        "{'balanceRevision':'" + revision + "','mode':" + mode + ",'date':'2027-04-20'}");
  }

  @Test
  void aDeficitWithoutContributorsNeedsSomeoneWhoAdvancedIt() throws Exception {
    approveRoute();
    expense(5000, "EUR", "{'kind':'fund'}");
    assertThat(minor(balance().get("fund").get("unallocatedDeficit"))).isEqualTo(5000);
    assertProblem(settle(revision(), null, "{'kind':'pending-shares'}"), 409, "FUND_DEFICIT_NO_CONTRIBUTORS");
    assertProblem(settle(revision(), null, "{'kind':'advanced-by'}"), 400, "REQUEST_INVALID");
    execute("UPDATE trip_member SET status = 'inactive' WHERE trip_id = ? AND id = ?", trip, bea);
    assertProblem(write(editor, "POST", "/common-fund/contributions", null,
        contribution(UUID.randomUUID(), bea, 100, "EUR")), 422, "FUND_MEMBER_INACTIVE");
    UUID key = UUID.randomUUID();
    String body = ("{'balanceRevision':'" + revision() + "','mode':{'kind':'advanced-by','memberId':'" + bea
        + "'},'date':'2027-04-20'}").replace('\'', '"');
    String settle = "/common-fund/settle-deficit";
    for (boolean replayed : List.of(false, true)) {
      var response = checked("POST", path(settle), json(as(owner, "/api/v1/trips" + path(settle))
          .header("If-None-Match", "*").header("Idempotency-Key", key.toString()), "POST", body));
      assertThat(ok(response).get("contributions")).hasSize(1);
      assertThat(response.headers().firstValue("Idempotency-Replayed").isPresent()).isEqualTo(replayed);
    }
    assertThat(lastNote()).isEqualTo("Déficit del fondo adelantado por {{m:" + bea + "}}");
  }

  @Test
  void theFundIsClosedAndReopened() throws Exception {
    assertProblem(write(owner, "PUT", "/common-fund/closed", null, "{'closed':true}"), 409, "ROUTE_NOT_APPROVED");
    assertProblem(write(editor, "PUT", "/common-fund/closed", null, "{'closed':true}"), 403, "PERMISSION_DENIED");
    approveRoute();
    assertThat(ok(write(owner, "PUT", "/common-fund/closed", null, "{'closed':true}")).get("closed").asBoolean())
        .isTrue();
    assertThat(lastNote()).isEqualTo("Fondo común cerrado y devolución calculada");
    assertThat(audited("fund_closed", "success", owner, trip, null)).isOne();
    assertThat(ok(write(owner, "PUT", "/common-fund/closed", 1, "{'closed':true}")).get("version").asInt()).isOne();
    execute("UPDATE booking_gate SET route_approved = false WHERE trip_id = ?", trip);
    assertThat(ok(write(owner, "PUT", "/common-fund/closed", 1, "{'closed':false}")).get("closed").asBoolean())
        .isFalse();
    assertThat(audited("fund_reopened", "success", owner, trip, null)).isOne();
  }

  @Test
  void theRatesOfTheTripOnlyMoveWhatIsNewOrPlanned() throws Exception {
    JsonNode none = ok(get(editor, path("/exchange-rates")));
    assertThat(none.get("version").isNull()).isTrue();
    assertThat(none.get("effective")).hasSize(11);
    UUID old = expense(10800, "USD", by(ana));
    long before = minor(balance().get("actualTotal"));
    assertThat(before).isEqualTo(10000);
    String revision = revision();

    JsonNode rates = ok(write(owner, "PUT", "/exchange-rates", null, "{'rates':{'USD':'2/1','COP':'4500/1'}}"));
    assertThat(rates.get("tableVersion").asString()).isEqualTo("trip-1");
    assertThat(rates.get("overrides").get("USD").asString()).isEqualTo("2/1");
    assertThat(lastNote()).isEqualTo("Tasas propias del viaje actualizadas (1 EUR = 2 USD · 4500 COP)");
    assertThat(audited("trip_rates_changed", "success", owner, trip, null)).isOne();
    assertThat(revision()).isEqualTo(revision);
    assertThat(minor(balance().get("actualTotal"))).isEqualTo(before);
    UUID recent = expense(10800, "USD", by(ana));
    assertThat(minor(balance().get("actualTotal"))).isEqualTo(before + 5400);
    assertThat(ok(get(editor, path("/booking-items/" + recent))).get("appliedRate").get("tableVersion").asString())
        .isEqualTo("trip-1");
    assertThat(ok(get(editor, path("/booking-items/" + old))).get("appliedRate").get("tableVersion").asString())
        .isEqualTo("legacy-2026-11");

    for (String invalid : List.of("{'EUR':'1/1'}", "{}", "{'USD':'0/1'}", "{'USD':'1.5'}", "{'USD':null}",
        "{'XXX':'1/1'}")) {
      assertProblem(write(owner, "PUT", "/exchange-rates", 1, "{'rates':" + invalid + "}"), 400, "REQUEST_INVALID");
    }
    assertConflict(write(owner, "PUT", "/exchange-rates", null, "{'rates':{'USD':'3/1'}}"), "ExchangeRates", trip, 1);
    JsonNode reset = ok(call(owner, "POST", path("/exchange-rates/reset"), 1, ""));
    assertThat(reset.get("version").asInt()).isEqualTo(2);
    assertThat(reset.get("tableVersion").asString()).isEqualTo("legacy-2026-11");
    assertThat(ok(write(owner, "PUT", "/exchange-rates", 2, "{'rates':{'USD':'3/1'}}")).get("tableVersion").asString())
        .isEqualTo("trip-3");
  }

  /** {@code P-18}: lo previsto sin tasa toma la del viaje al ser gasto real. */
  @Test
  void aGeneratedItemIsSealedWithTheTripRateWhenItIsBooked() throws Exception {
    String route = ok(get(owner, path("/plan"))).get("agendaRouteId").asString();
    ok(call(editor, "POST", path("/plan/routes/" + route + "/stops"), 1, "{'id':'" + UUID.randomUUID() + "','place':"
        + "{'name':'Roma','countryKey':null,'countryNameEs':'Italia','countryNameEn':'Italy','point':{'lat':41.9,"
        + "'lon':12.5}},'paint':{'color':'#10b981','category':'visited'},'paintCountry':false,'nights':2}"));
    ok(call(editor, "PUT", path("/plan/budget-settings"), 2, "{'tier':'mid','displayCurrency':'USD'}"));
    ok(call(editor, "POST", path("/booking-items/sync-from-route"), null, "{'addMissing':true}"));
    ok(write(owner, "PUT", "/exchange-rates", null, "{'rates':{'USD':'2/1'}}"));
    JsonNode item = ok(get(editor, path("/booking-items"))).get("items").get(0);
    long cost = minor(item.get("cost"));
    assertThat(item.get("cost").get("currency").asString()).isEqualTo("USD");
    assertThat(minor(balance().get("plannedTotal"))).isEqualTo(cost / 2);
    JsonNode reserved = ok(call(editor, "PUT", path("/booking-items/" + item.get("id").asString() + "/status"), 1,
        "{'status':'reserved'}"));
    assertThat(reserved.get("appliedRate").get("tableVersion").asString()).isEqualTo("trip-1");
    assertThat(minor(balance().get("actualTotal"))).isEqualTo(cost / 2);
    assertThat(balance().get("displayCurrency").asString()).isEqualTo("USD");
  }

  @Test
  void aTripHasAtMostTwoThousandPaymentsAndContributions() throws Exception {
    approveRoute();
    ok(write(editor, "POST", "/common-fund/contributions", null, contribution(UUID.randomUUID(), ana, 1, "EUR")));
    execute("INSERT INTO payment (trip_id, id, from_member_id, to_member_id, amount_minor, amount_currency,"
        + " rate_table_version, rate_from, rate_to, rate_num, rate_den, type, date, method) SELECT ?, uuidv7(), ?, ?, 1,"
        + " 'EUR', 'legacy-2026-11', 'EUR', 'EUR', 1, 1, 'full', '2027-04-12', 'Otro' FROM generate_series(1, 2000)",
        trip, bea, ana);
    execute("INSERT INTO fund_contribution (trip_id, id, position, member_id, amount_minor, amount_currency,"
        + " amount_eur_minor, rate_table_version, rate_from, rate_to, rate_num, rate_den, date, method, status, origin) SELECT ?,"
        + " uuidv7(), n, ?, 1, 'EUR', 1, 'legacy-2026-11', 'EUR', 'EUR', 1, 1, '2027-04-12', 'Otro', 'paid', 'manual'"
        + " FROM generate_series(1, 1999) n", trip, ana);
    assertProblem(call(editor, "POST", path("/payments"), null, payment(UUID.randomUUID(), revision(), 1)), 409,
        "COLLECTION_LIMIT_REACHED");
    assertProblem(write(editor, "POST", "/common-fund/contributions", 1,
        contribution(UUID.randomUUID(), ana, 1, "EUR")), 409, "COLLECTION_LIMIT_REACHED");
  }
}

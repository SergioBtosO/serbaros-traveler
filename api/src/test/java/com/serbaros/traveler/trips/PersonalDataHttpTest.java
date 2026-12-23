package com.serbaros.traveler.trips;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.platform.ApiTestBase;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import tools.jackson.databind.JsonNode;

/** PII sintética: solo sale por su recurso, y solo para quien puede verla. */
@ExtendWith(OutputCaptureExtension.class)
class PersonalDataHttpTest extends ApiTestBase {

  private static final String SECRET = "DOC-SINTETICO-4471";
  private static final String DATA = "{'birthDate':'1990-01-01','document':'" + SECRET
      + "','city':' ','country':null,'phone':null,'email':'pii-4471@example.com'}";
  private static final String EMPTY = "{'birthDate':null,'document':null,'city':null,'country':null,'phone':null,"
      + "'email':null}";

  private Person owner;
  private Person bea;
  private UUID ana;
  private UUID beasSheet;
  private UUID trip;

  @BeforeEach
  void aTripWithTwoLinkedPeople() throws Exception {
    owner = person("Ana");
    bea = person("Bea");
    ana = UUID.randomUUID();
    trip = createTrip(owner, ana);
    beasSheet = member(trip);
    join(trip, bea, "viewer");
    execute("UPDATE trip_membership SET member_id = ? WHERE trip_id = ? AND user_id = ?", beasSheet, trip, bea.id());
  }

  private String path(UUID member) {
    return "/" + trip + "/members/" + member + "/personal-data";
  }

  private HttpResponse<String> create(Person person, UUID member) throws Exception {
    return checked("PUT", path(member), json(as(person, "/api/v1/trips" + path(member)).header("If-None-Match", "*"),
        "PUT", DATA.replace('\'', '"')));
  }

  @Test
  void everyoneManagesTheirOwnSheetEvenAViewer() throws Exception {
    JsonNode none = ok(get(bea, path(beasSheet)));
    assertThat(none.get("version").isNull()).isTrue();
    assertThat(none.get("data").get("document").isNull()).isTrue();
    var created = create(bea, beasSheet);
    assertThat(ok(created).get("version").asInt()).isEqualTo(1);
    assertThat(created.headers().firstValue("ETag")).hasValue("\"1\"");
    assertThat(ok(get(bea, path(beasSheet))).get("data").toString()).isEqualTo(
        "{\"birthDate\":\"1990-01-01\",\"document\":\"" + SECRET + "\",\"city\":null,\"country\":null,\"phone\":null,"
            + "\"email\":\"pii-4471@example.com\"}");
    assertConflict(create(bea, beasSheet), "MemberPersonalData", beasSheet, 1);
    assertThat(ok(call(bea, "PUT", path(beasSheet), 1, DATA)).get("version").asInt()).isEqualTo(2);
    assertConflict(call(bea, "DELETE", path(beasSheet), 1, ""), "MemberPersonalData", beasSheet, 2);
    JsonNode cleared = ok(call(bea, "DELETE", path(beasSheet), 2, ""));
    assertThat(cleared.get("version").asInt()).isEqualTo(3);
    assertThat(cleared.toString()).doesNotContain(SECRET);
    assertThat(count("SELECT count(*) FROM removal_log WHERE trip_id = ? AND member_id = ? AND kind ="
        + " 'personal_data_deleted'", trip, beasSheet)).isOne();
    assertThat(count("SELECT count(*) FROM security_audit_event WHERE trip_id = ?", trip)).isZero();
  }

  @Test
  void theSheetOfAnotherPersonIsOnlyForAnOwnerAndLeavesATrace() throws Exception {
    ok(create(owner, ana));
    for (UUID other : List.of(ana, UUID.randomUUID())) {
      assertProblem(get(bea, path(other)), 403, "PERMISSION_DENIED");
      assertProblem(create(bea, other), 403, "PERMISSION_DENIED");
      assertProblem(call(bea, "DELETE", path(other), 1, ""), 403, "PERMISSION_DENIED");
    }
    assertThat(audited("personal_data_any", "denied", bea, trip, null)).isEqualTo(6);
    ok(create(owner, beasSheet));
    ok(get(owner, path(beasSheet)));
    ok(call(owner, "DELETE", path(beasSheet), 1, ""));
    for (String action : List.of("personal_data_changed", "personal_data_read", "personal_data_cleared")) {
      assertThat(audited(action, "success", owner, trip, beasSheet)).as(action).isOne();
    }
    assertProblem(get(owner, path(UUID.randomUUID())), 404, "RESOURCE_NOT_FOUND");
  }

  @Test
  void aProposedLinkDoesNotOpenTheSheet() throws Exception {
    Person pau = person("Pau");
    join(trip, pau, "editor");
    execute("UPDATE trip_membership SET proposed_member_id = ? WHERE trip_id = ? AND user_id = ?", ana, trip, pau.id());
    assertProblem(get(pau, path(ana)), 403, "PERMISSION_DENIED");
  }

  @Test
  void requiredDataIsAskedForButNeverPreventsErasure() throws Exception {
    ok(call(owner, "PUT", "/" + trip + "/member-fields", 1, "{'birthDate':'optional','document':'required',"
        + "'city':'optional','country':'optional','phone':'optional','email':'optional'}"));
    String member = "{'id':'" + UUID.randomUUID() + "','name':'Cai'";
    assertProblem(call(owner, "POST", "/" + trip + "/members", 2, member + "}"), 422, "MEMBER_FIELD_REQUIRED");
    assertProblem(call(owner, "POST", "/" + trip + "/members", 2, member + ",'personalData':" + EMPTY + "}"), 422,
        "MEMBER_FIELD_REQUIRED");
    ok(create(bea, beasSheet));
    assertProblem(call(bea, "PUT", path(beasSheet), 1, EMPTY), 422, "MEMBER_FIELD_REQUIRED");
    ok(call(bea, "DELETE", path(beasSheet), 1, ""));
  }

  @Test
  void preconditionsAreOneOrTheOther() throws Exception {
    assertProblem(call(bea, "PUT", path(beasSheet), null, DATA), 400, "PRECONDITION_REQUIRED");
    var both = json(as(bea, "/api/v1/trips" + path(beasSheet)).header("If-None-Match", "*").header("If-Match", "\"1\""),
        "PUT", DATA.replace('\'', '"'));
    assertProblem(checked("PUT", path(beasSheet), both), 400, "PRECONDITION_REQUIRED");
    assertConflict(call(bea, "PUT", path(beasSheet), 1, DATA), "MemberPersonalData", beasSheet, null);
    assertConflict(call(bea, "DELETE", path(beasSheet), 1, ""), "MemberPersonalData", beasSheet, null);
  }

  @Test
  void itNeverComesOutAnywhereElse(CapturedOutput output) throws Exception {
    UUID cai = UUID.randomUUID();
    UUID key = UUID.randomUUID();
    String member = "{'id':'" + cai + "','name':'Nombre-Sintetico','personalData':" + DATA + "}";
    var added = call(owner, "POST", "/" + trip + "/members", 1, key, member);
    ok(added);
    // La misma clave con otro documento es otra petición.
    assertProblem(call(owner, "POST", "/" + trip + "/members", 1, key, member.replace(SECRET, "OTRO")), 422,
        "IDEMPOTENCY_KEY_REUSED");
    assertThat(ok(get(owner, path(cai))).toString()).contains(SECRET);
    var invalid = call(owner, "PUT", path(cai), 1, DATA.replace(SECRET, SECRET.repeat(20)));
    assertThat(assertProblem(invalid, 400, "REQUEST_INVALID").get("errors").toString())
        .isEqualTo("[{\"pointer\":\"/document\",\"code\":\"TOO_LONG\"}]");
    for (var response : List.of(added, invalid, get(owner, "/" + trip), get(owner, ""),
        get(owner, "/" + trip + "/activity"), get(owner, "/" + trip + "/plan"))) {
      assertThat(response.body()).doesNotContain(SECRET, "pii-4471");
    }
    assertThat(output.getAll()).contains("personal-data").doesNotContain(SECRET, "pii-4471", "Nombre-Sintetico");
  }
}

package com.serbaros.traveler.access;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.platform.TripTestBase;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.yaml.snakeyaml.Yaml;
import tools.jackson.databind.JsonNode;

/** Membresías, invitaciones y vínculos por HTTP, con PostgreSQL (07, §5 y 08, §4). */
@ExtendWith(OutputCaptureExtension.class)
class AccessHttpTest extends TripTestBase {

  private Person owner;
  private Person editor;
  private UUID trip;

  @BeforeEach
  void aTrip() throws Exception {
    owner = person("Olga");
    editor = person("Edu");
    trip = trip(owner);
    join(trip, editor, "editor");
  }

  // --- Utilidades

  private String path(String rest) {
    return "/api/v1/trips/" + trip + rest;
  }

  private HttpResponse<String> call(Person person, String method, String path, Integer version, String body)
      throws Exception {
    HttpRequest.Builder request = as(person, path);
    return send(json(version == null ? request : request.header("If-Match", "\"" + version + "\""), method, body));
  }

  private static JsonNode ok(HttpResponse<String> response) {
    assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
    assertCommonHeaders(response);
    return body(response);
  }

  /** Una membresía recién cambiada: su versión va también en el {@code ETag}. */
  private static JsonNode changed(HttpResponse<String> response) {
    JsonNode membership = ok(response);
    assertThat(response.headers().firstValue("ETag")).hasValue("\"" + membership.get("version").asInt() + "\"");
    return membership;
  }

  private static void done(HttpResponse<String> response) {
    assertThat(response.statusCode()).as(response.body()).isEqualTo(204);
    assertCommonHeaders(response);
  }

  private HttpResponse<String> role(Person by, Person whose, int version, String role) throws Exception {
    return call(by, "PUT", path("/memberships/" + whose.id() + "/role"), version, "{\"role\":\"" + role + "\"}");
  }

  private HttpResponse<String> expel(Person by, Person whom, int version) throws Exception {
    return call(by, "DELETE", path("/memberships/" + whom.id()), version, "");
  }

  private HttpResponse<String> leave(Person who) throws Exception {
    return call(who, "POST", path("/leave"), null, "");
  }

  /** @param step vacío para proponer, {@code /confirm} o {@code /reject} */
  private HttpResponse<String> link(Person by, Person whose, String step, int version, UUID member) throws Exception {
    return call(by, step.isEmpty() ? "PUT" : "POST", path("/memberships/" + whose.id() + "/link-proposal" + step),
        version, "{\"memberId\":\"" + member + "\"}");
  }

  private HttpResponse<String> linkMyself(Person who, int version, UUID member) throws Exception {
    return call(who, "PUT", path("/my-link"), version, "{\"memberId\":\"" + member + "\"}");
  }

  private HttpResponse<String> invite(Person by, UUID key, UUID id, String role, UUID member) throws Exception {
    return send(json(as(by, path("/invitations")).header("Idempotency-Key", key.toString()), "POST",
        "{\"id\":\"" + id + "\",\"role\":\"" + role + "\",\"memberId\":" + (member == null ? null : "\"" + member + "\"")
            + "}"));
  }

  private String token(Person by, String role, UUID member) throws Exception {
    var response = invite(by, UUID.randomUUID(), UUID.randomUUID(), role, member);
    assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
    return body(response).get("token").asString();
  }

  private HttpResponse<String> preview(Person who, String token) throws Exception {
    return call(who, "POST", "/api/v1/invitations/preview", null, "{\"token\":\"" + token + "\"}");
  }

  private HttpResponse<String> accept(Person who, String token) throws Exception {
    return call(who, "POST", "/api/v1/invitations/accept", null, "{\"token\":\"" + token + "\"}");
  }

  private Map<String, JsonNode> memberships(Person seenBy) throws Exception {
    var all = new java.util.HashMap<String, JsonNode>();
    ok(send(as(seenBy, path("/memberships")))).get("items")
        .forEach(item -> all.put(item.get("userId").asString(), item));
    return all;
  }

  private JsonNode membership(Person seenBy, Person whose) throws Exception {
    return memberships(seenBy).get(whose.id().toString());
  }

  private String invitationStatus(String token) throws Exception {
    for (String status : List.of("pending", "accepted", "revoked")) {
      if (count("SELECT count(*) FROM trip_invitation WHERE token_hash = ? AND status = ?", sha256(token), status) == 1) {
        return status;
      }
    }
    return null;
  }

  private long removals(String kind, Person person) throws Exception {
    return count("SELECT count(*) FROM removal_log WHERE kind = ? AND trip_id = ? AND user_id = ?",
        kind, trip, person.id());
  }

  private static <T> List<T> together(List<Callable<T>> tasks) throws Exception {
    List<T> results = new ArrayList<>();
    try (var threads = Executors.newFixedThreadPool(tasks.size())) {
      for (Future<T> task : threads.invokeAll(tasks)) {
        results.add(task.get());
      }
    }
    return results;
  }

  // --- Ver quién tiene acceso

  @Test
  void listShowsNamesAndRolesInOrder() throws Exception {
    Person viewer = person(null);
    join(trip, viewer, "viewer");
    var all = memberships(viewer);
    assertThat(all).hasSize(3);
    assertThat(all.get(owner.id().toString()).get("displayName").asString()).isEqualTo("Olga");
    assertThat(all.get(owner.id().toString()).get("role").asString()).isEqualTo("owner");
    assertThat(all.get(owner.id().toString()).get("isMe").asBoolean()).isFalse();
    assertThat(all.get(viewer.id().toString()).get("displayName").isNull()).isTrue();
    assertThat(all.get(viewer.id().toString()).get("isMe").asBoolean()).isTrue();
  }

  @Test
  void listsAreSplitInPages() throws Exception {
    for (int extra = 0; extra < 3; extra++) {
      join(trip, person("Extra"), "viewer");
    }
    // Con la misma fecha, decide el id.
    execute("UPDATE trip_membership SET created_at = now() WHERE trip_id = ? AND role = 'viewer'", trip);
    List<String> seen = new ArrayList<>();
    String cursor = "";
    int pages = 0;
    do {
      JsonNode page = ok(send(as(owner, path("/memberships?limit=2" + cursor))));
      page.get("items").forEach(item -> seen.add(item.get("userId").asString()));
      cursor = page.get("nextCursor").isNull() ? null : "&cursor=" + page.get("nextCursor").asString();
      pages++;
    } while (cursor != null);
    assertThat(pages).isEqualTo(3);
    assertThat(seen).hasSize(5).doesNotHaveDuplicates().startsWith(owner.id().toString(), editor.id().toString());

    for (int number = 0; number < 3; number++) {
      token(owner, "viewer", null);
    }
    JsonNode first = ok(send(as(owner, path("/invitations?limit=2"))));
    JsonNode second = ok(send(as(owner, path("/invitations?limit=2&cursor=" + first.get("nextCursor").asString()))));
    assertThat(first.get("items").size()).isEqualTo(2);
    assertThat(second.get("items").size()).isOne();
    assertThat(second.get("nextCursor").isNull()).isTrue();
  }

  @ParameterizedTest
  @ValueSource(strings = {"limit=0", "limit=201", "limit=x", "cursor=", "cursor=x", "cursor=%F0%9F%98%80",
      // «+1000000000-12-31T23:59:59Z 0…0»: Java la entiende y PostgreSQL no.
      "cursor=KzEwMDAwMDAwMDAtMTItMzFUMjM6NTk6NTlaIDAwMDAwMDAwLTAwMDAtNDAwMC04MDAwLTAwMDAwMDAwMDAwMA"})
  void invalidPageIsRejected(String query) throws Exception {
    assertProblem(send(as(owner, path("/memberships?" + query))), 400, "REQUEST_INVALID");
  }

  // --- Roles, salir y expulsar

  @Test
  void changingARoleNeedsTheCurrentVersion() throws Exception {
    assertProblem(call(owner, "PUT", path("/memberships/" + editor.id() + "/role"), null, "{\"role\":\"viewer\"}"),
        400, "PRECONDITION_REQUIRED");
    assertThat(changed(role(owner, editor, 1, "viewer")).get("version").asInt()).isEqualTo(2);
    assertThat(removals("role_lowered", editor)).isOne();
    assertThat(audited("role_changed", "success", owner, trip, editor.id())).isOne();

    JsonNode problem = assertProblem(role(owner, editor, 1, "owner"), 409, "VERSION_CONFLICT");
    assertThat(problem.get("aggregate").get("type").asString()).isEqualTo("TripMembership");
    assertThat(problem.get("aggregate").get("id").asString()).isEqualTo(editor.id().toString());
    assertThat(problem.get("aggregate").get("currentVersion").asInt()).isEqualTo(2);

    // El mismo rol no cambia nada.
    assertThat(changed(role(owner, editor, 2, "viewer")).get("version").asInt()).isEqualTo(2);
    assertThat(changed(role(owner, editor, 2, "editor")).get("role").asString()).isEqualTo("editor");
    assertThat(removals("role_lowered", editor)).isOne(); // Subir no es una reducción.
  }

  @ParameterizedTest
  @ValueSource(strings = {"{\"role\":\"admin\"}", "{\"role\":null}", "{}", "{\"role\":\"owner\",\"x\":1}", "{\"role\":0}"})
  void invalidRoleIsRejected(String body) throws Exception {
    assertProblem(call(owner, "PUT", path("/memberships/" + editor.id() + "/role"), 1, body), 400, "REQUEST_INVALID");
  }

  @Test
  void aTripAlwaysKeepsAnOwner() throws Exception {
    assertProblem(leave(owner), 409, "LAST_OWNER_REQUIRED");
    assertProblem(role(owner, owner, 1, "viewer"), 409, "LAST_OWNER_REQUIRED");
    assertProblem(expel(owner, owner, 1), 409, "LAST_OWNER_REQUIRED");

    changed(role(owner, editor, 1, "owner"));
    done(leave(owner));
    assertProblem(send(as(owner, path("/memberships"))), 404, "TRIP_NOT_FOUND");
    assertThat(removals("membership_removed", owner)).isOne();
    assertThat(audited("membership_left", "success", owner, trip, owner.id())).isOne();
    assertProblem(leave(editor), 409, "LAST_OWNER_REQUIRED");
  }

  @Test
  void twoOwnersRemovingEachOtherLeaveOne() throws Exception {
    for (int round = 0; round < 10; round++) {
      Person first = person("Uno");
      Person second = person("Dos");
      trip = trip(first);
      join(trip, second, "owner");
      var statuses = together(List.<Callable<Integer>>of(
          () -> expel(first, second, 1).statusCode(), () -> expel(second, first, 1).statusCode()));
      assertThat(statuses).containsExactlyInAnyOrder(204, 404);
      assertThat(count("SELECT count(*) FROM trip_membership WHERE trip_id = ? AND role = 'owner'", trip)).isOne();
    }
  }

  @Test
  void twoOwnersLeavingAtOnceLeaveOne() throws Exception {
    for (int round = 0; round < 10; round++) {
      Person first = person("Uno");
      Person second = person("Dos");
      trip = trip(first);
      join(trip, second, "owner");
      var statuses = together(List.<Callable<Integer>>of(
          () -> leave(first).statusCode(), () -> role(second, second, 1, "editor").statusCode()));
      assertThat(statuses).contains(409).containsAnyOf(200, 204);
    }
  }

  @Test
  void expelledMemberLosesAccessAtOnceAndKeepsTheTravelerRecord() throws Exception {
    UUID member = member(trip);
    execute("UPDATE trip_membership SET member_id = ? WHERE trip_id = ? AND user_id = ?", member, trip, editor.id());
    assertProblem(expel(owner, editor, 9), 409, "VERSION_CONFLICT");
    done(expel(owner, editor, 1));
    assertProblem(send(as(editor, path("/memberships"))), 404, "TRIP_NOT_FOUND");
    assertProblem(expel(owner, editor, 1), 404, "RESOURCE_NOT_FOUND");
    assertThat(count("SELECT count(*) FROM trip_member WHERE id = ?", member)).isOne();
    assertThat(removals("membership_removed", editor)).isOne();
    assertThat(audited("membership_removed", "success", owner, trip, editor.id())).isOne();
  }

  @ParameterizedTest
  @ValueSource(strings = {"expelled", "demoted", "left", "demoted by themselves"})
  void whoStopsBeingOwnerLosesTheirPendingInvitations(String how) throws Exception {
    Person second = person("Dos");
    join(trip, second, "owner");
    String theirs = token(second, "editor", null);
    String mine = token(owner, "editor", null);
    switch (how) {
      case "expelled" -> done(expel(owner, second, 1));
      case "demoted" -> changed(role(owner, second, 1, "viewer"));
      case "left" -> done(leave(second));
      default -> assertThat(changed(role(second, second, 1, "editor")).has("pendingLink")).isFalse();
    }
    assertThat(invitationStatus(theirs)).isEqualTo("revoked");
    assertThat(invitationStatus(mine)).isEqualTo("pending");
    assertProblem(accept(person("Con enlace"), theirs), 404, "INVITATION_NOT_VALID");
  }

  @Test
  void identifiersOfAnotherTripDoNotWork() throws Exception {
    Person other = person("Ajena");
    UUID foreignTrip = trip(other);
    UUID foreignMember = member(foreignTrip);
    execute("INSERT INTO trip_invitation (trip_id, id, token_hash, role, expires_at) VALUES (?, ?, ?, 'viewer',"
        + " now() + interval '1 day')", foreignTrip, foreignMember, sha256("otra " + foreignTrip));

    assertProblem(expel(owner, other, 1), 404, "RESOURCE_NOT_FOUND");
    assertProblem(role(owner, other, 1, "viewer"), 404, "RESOURCE_NOT_FOUND");
    assertProblem(call(owner, "DELETE", path("/invitations/" + foreignMember), 1, ""), 404, "RESOURCE_NOT_FOUND");
    assertProblem(link(owner, editor, "", 1, foreignMember), 422, "REFERENCE_INVALID");
    assertProblem(linkMyself(owner, 1, foreignMember), 422, "REFERENCE_INVALID");
    assertProblem(invite(owner, UUID.randomUUID(), UUID.randomUUID(), "viewer", foreignMember), 422, "REFERENCE_INVALID");
    assertThat(count("SELECT count(*) FROM trip_membership WHERE trip_id = ?", foreignTrip)).isOne();
  }

  // --- Vínculos

  @Test
  void theEmailIsOnlyForOwnersAndOnlyWhilePending() throws Exception {
    UUID member = member(trip);
    assertThat(membership(owner, editor).get("pendingLink").isNull()).isTrue();

    JsonNode pending = changed(link(owner, editor, "", 1, member));
    assertThat(pending.get("memberId").isNull()).isTrue();
    assertThat(pending.get("pendingLink").get("memberId").asString()).isEqualTo(member.toString());
    assertThat(pending.get("pendingLink").get("verifiedEmail").asString()).isEqualTo(editor.email());
    assertThat(membership(owner, editor)).isEqualTo(pending);
    // El propio interesado tampoco sabe que hay una propuesta.
    var seenByEditor = send(as(editor, path("/memberships")));
    assertThat(seenByEditor.body()).doesNotContain("pendingLink", "@example.com", member.toString());

    JsonNode confirmed = changed(link(owner, editor, "/confirm", 2, member));
    assertThat(confirmed.get("memberId").asString()).isEqualTo(member.toString());
    assertThat(confirmed.get("pendingLink").isNull()).isTrue();
    assertThat(send(as(owner, path("/memberships"))).body()).doesNotContain("@example.com");
    for (String event : List.of("member_link_proposed", "member_link_confirmed")) {
      assertThat(audited(event, "success", owner, trip, editor.id())).isOne();
    }
  }

  @Test
  void accountWithoutVerifiedEmailShowsNull() throws Exception {
    execute("UPDATE user_account SET email = NULL WHERE id = ?", editor.id());
    JsonNode pending = changed(link(owner, editor, "", 1, member(trip))).get("pendingLink");
    assertThat(pending.get("verifiedEmail").isNull()).isTrue();
  }

  @Test
  void rejectingKeepsAccessAndRole() throws Exception {
    UUID member = member(trip);
    changed(link(owner, editor, "", 1, member));
    JsonNode rejected = changed(link(owner, editor, "/reject", 2, member));
    assertThat(rejected.get("role").asString()).isEqualTo("editor");
    assertThat(rejected.get("memberId").isNull()).isTrue();
    assertThat(rejected.get("pendingLink").isNull()).isTrue();
    assertThat(audited("member_link_rejected", "success", owner, trip, editor.id())).isOne();
    ok(send(as(editor, path("/memberships"))));
  }

  @Test
  void onlyTheProposalThatWasSeenCanBeDecided() throws Exception {
    UUID seen = member(trip);
    UUID other = member(trip);
    assertProblem(link(owner, editor, "/confirm", 1, seen), 409, "MEMBER_LINK_CHANGED"); // No hay propuesta.
    changed(link(owner, editor, "", 1, seen));
    assertProblem(link(owner, editor, "/confirm", 2, other), 409, "MEMBER_LINK_CHANGED");
    assertProblem(link(owner, editor, "/reject", 2, other), 409, "MEMBER_LINK_CHANGED");
    changed(link(owner, editor, "", 2, other)); // Otra propuesta sustituye a la anterior.
    assertProblem(link(owner, editor, "/confirm", 2, seen), 409, "VERSION_CONFLICT");
  }

  @Test
  void oneTravelerRecordBelongsToOneAccount() throws Exception {
    UUID member = member(trip);
    Person viewer = person("Vera");
    join(trip, viewer, "viewer");
    changed(link(owner, editor, "", 1, member));
    changed(link(owner, viewer, "", 1, member)); // Dos propuestas a la vez se admiten.
    changed(link(owner, editor, "/confirm", 2, member));

    JsonNode cleared = membership(owner, viewer);
    assertThat(cleared.get("pendingLink").isNull()).isTrue();
    assertThat(cleared.get("version").asInt()).isEqualTo(3);
    assertProblem(link(owner, viewer, "", 3, member), 409, "MEMBER_LINK_CHANGED");
    assertProblem(linkMyself(owner, 1, member), 409, "MEMBER_LINK_CHANGED");
    assertProblem(link(owner, editor, "", 3, member(trip)), 409, "MEMBER_LINK_CHANGED"); // Ya tiene ficha.
  }

  @Test
  void anOwnerLinksThemselvesInOneStepAndUnlinks() throws Exception {
    UUID member = member(trip);
    changed(link(owner, editor, "", 1, member));
    assertThat(changed(linkMyself(owner, 1, member)).get("memberId").asString()).isEqualTo(member.toString());
    assertThat(changed(linkMyself(owner, 2, member)).get("version").asInt()).isEqualTo(2); // Repetir no cambia nada.
    assertProblem(linkMyself(owner, 2, member(trip)), 409, "MEMBER_LINK_CHANGED");
    assertThat(membership(owner, editor).get("pendingLink").isNull()).isTrue();
    assertThat(audited("member_linked", "success", owner, trip, owner.id())).isOne();

    String unlink = path("/memberships/" + owner.id() + "/link");
    assertThat(changed(call(owner, "DELETE", unlink, 2, "")).get("memberId").isNull()).isTrue();
    assertThat(count("SELECT count(*) FROM removal_log WHERE kind = 'member_unlinked' AND member_id = ?", member)).isOne();
    assertThat(changed(call(owner, "DELETE", unlink, 3, "")).get("version").asInt()).isEqualTo(3);
    assertThat(audited("member_unlinked", "success", owner, trip, owner.id())).isOne();
  }

  // --- Invitaciones

  @Test
  void anInvitationIsAcceptedWithItsRoleAndAPendingLink() throws Exception {
    UUID member = member(trip);
    UUID id = UUID.randomUUID();
    JsonNode created = body(invite(owner, UUID.randomUUID(), id, "viewer", member));
    String token = created.get("token").asString();
    assertThat(token).matches("[A-Za-z0-9_-]{43}");
    assertThat(created.get("invitation").get("status").asString()).isEqualTo("pending");
    assertThat(count("SELECT count(*) FROM trip_invitation WHERE id = ? AND token_hash = ?"
        + " AND expires_at = created_at + interval '7 days'", id, sha256(token))).isOne();

    Person guest = person("Gala");
    JsonNode preview = ok(preview(guest, token));
    assertThat(preview.get("tripTitle").asString()).isEqualTo("Viaje ficticio");
    assertThat(preview.get("invitedBy").asString()).isEqualTo("Olga");
    assertThat(preview.get("role").asString()).isEqualTo("viewer");
    assertThat(preview.get("existingTripId").isNull()).isTrue();
    assertThat(invitationStatus(token)).isEqualTo("pending");

    JsonNode accepted = ok(accept(guest, token));
    assertThat(accepted.get("tripId").asString()).isEqualTo(trip.toString());
    assertThat(accepted.get("role").asString()).isEqualTo("viewer");
    assertThat(accepted.get("linkPending").asBoolean()).isTrue();
    assertThat(membership(owner, guest).get("pendingLink").get("verifiedEmail").asString()).isEqualTo(guest.email());
    assertThat(audited("invitation_created", "success", owner, trip, id)).isOne();
    assertThat(audited("invitation_accepted", "success", guest, trip, id)).isOne();

    var list = send(as(owner, path("/invitations")));
    assertThat(ok(list).get("items").get(0).get("status").asString()).isEqualTo("accepted");
    assertThat(list.body()).doesNotContain(token);
  }

  @Test
  void usedExpiredRevokedAndUnknownInvitationsLookTheSame() throws Exception {
    String used = token(owner, "viewer", null);
    ok(accept(person("Primera"), used));
    String expired = token(owner, "viewer", null);
    execute("UPDATE trip_invitation SET expires_at = now() - interval '1 minute' WHERE token_hash = ?", sha256(expired));
    UUID id = UUID.randomUUID();
    String revoked = body(invite(owner, UUID.randomUUID(), id, "viewer", null)).get("token").asString();
    done(call(owner, "DELETE", path("/invitations/" + id), 1, ""));
    assertThat(audited("invitation_revoked", "success", owner, trip, id)).isOne();

    Person guest = person("Gala");
    List<String> answers = new ArrayList<>();
    for (String token : List.of(used, expired, revoked, "x".repeat(43))) {
      for (var response : List.of(preview(guest, token), accept(guest, token))) {
        assertProblem(response, 404, "INVITATION_NOT_VALID");
        answers.add(response.body().replaceAll("[0-9a-f-]{36}", ""));
      }
    }
    assertThat(answers).containsOnly(answers.getFirst());
    assertThat(body(send(as(owner, path("/invitations")))).get("items")).extracting(item -> item.get("status").asString())
        .containsExactly("accepted", "expired", "revoked");
  }

  @Test
  void whoIsAlreadyAMemberDoesNotSpendItNorChangeRole() throws Exception {
    String token = token(owner, "viewer", null);
    assertThat(ok(preview(editor, token)).get("existingTripId").asString()).isEqualTo(trip.toString());
    assertThat(ok(accept(editor, token)).get("role").asString()).isEqualTo("editor");
    assertThat(invitationStatus(token)).isEqualTo("pending");

    // Repetir tras un corte de red: ya gastada, pero es miembro.
    Person guest = person("Gala");
    ok(accept(guest, token));
    assertThat(ok(accept(guest, token)).get("tripId").asString()).isEqualTo(trip.toString());
    // Al salir, ese enlace ya no sirve para volver.
    done(leave(guest));
    assertProblem(accept(guest, token), 404, "INVITATION_NOT_VALID");
  }

  @Test
  void onlyOneOfTwoPeopleUsesTheSameLink() throws Exception {
    for (int round = 0; round < 5; round++) {
      String token = token(owner, "viewer", null);
      Person first = person("Una");
      Person second = person("Otra");
      assertThat(together(List.<Callable<Integer>>of(
          () -> accept(first, token).statusCode(), () -> accept(second, token).statusCode())))
          .containsExactlyInAnyOrder(200, 404);
    }
  }

  @Test
  void aTravelerRecordTakenMeanwhileIsNotProposed() throws Exception {
    UUID member = member(trip);
    String token = token(owner, "viewer", member);
    changed(linkMyself(owner, 1, member));
    assertThat(ok(accept(person("Gala"), token)).get("linkPending").asBoolean()).isFalse();
    assertProblem(invite(owner, UUID.randomUUID(), UUID.randomUUID(), "viewer", member), 409, "MEMBER_LINK_CHANGED");
  }

  @Test
  void repeatingACreationDoesNotInviteTwice() throws Exception {
    UUID key = UUID.randomUUID();
    UUID id = UUID.randomUUID();
    var first = invite(owner, key, id, "viewer", null);
    assertThat(first.headers().firstValue("Idempotency-Replayed")).isEmpty();
    var again = invite(owner, key, id, "viewer", null);
    assertThat(again.statusCode()).isEqualTo(201);
    assertThat(again.headers().firstValue("Idempotency-Replayed")).hasValue("true");
    assertThat(body(again).get("token").isNull()).isTrue(); // Solo se entrega una vez.
    assertThat(body(again).get("invitation")).isEqualTo(body(first).get("invitation"));

    assertProblem(invite(owner, key, id, "editor", null), 422, "IDEMPOTENCY_KEY_REUSED");
    assertProblem(invite(owner, UUID.randomUUID(), id, "viewer", null), 409, "ID_ALREADY_EXISTS");
    execute("DELETE FROM trip_invitation WHERE id = ?", id);
    assertProblem(invite(owner, key, id, "viewer", null), 409, "IDEMPOTENT_RESULT_GONE");
    execute("UPDATE idempotency_key SET expires_at = now() - interval '1 minute' WHERE key = ?", key);
    assertThat(body(invite(owner, key, id, "viewer", null)).get("token").isNull()).isFalse(); // Pasadas 24 horas.
  }

  @Test
  void aRejectedCreationDoesNotSpendTheKey() throws Exception {
    UUID key = UUID.randomUUID();
    UUID id = UUID.randomUUID();
    assertProblem(invite(owner, key, id, "viewer", UUID.randomUUID()), 422, "REFERENCE_INVALID");
    assertThat(invite(owner, key, id, "viewer", null).statusCode()).isEqualTo(201);
  }

  @Test
  void simultaneousRepetitionsCreateOne() throws Exception {
    UUID key = UUID.randomUUID();
    UUID id = UUID.randomUUID();
    List<Callable<HttpResponse<String>>> requests = new ArrayList<>();
    for (int request = 0; request < 5; request++) {
      requests.add(() -> invite(owner, key, id, "viewer", null));
    }
    var responses = together(requests);
    assertThat(responses).allMatch(response -> response.statusCode() == 201);
    assertThat(responses).filteredOn(response -> !body(response).get("token").isNull()).hasSize(1);
  }

  @ParameterizedTest
  @CsvSource(nullValues = "-", value = {"-, viewer, IDEMPOTENCY_KEY_REQUIRED", "1-1-1-1-1, viewer, REQUEST_INVALID",
      "3f0c0000-0000-4000-8000-000000000001, owner, REQUEST_INVALID"})
  void invalidCreationIsRejected(String key, String role, String code) throws Exception {
    HttpRequest.Builder request = as(owner, path("/invitations"));
    assertProblem(send(json(key == null ? request : request.header("Idempotency-Key", key), "POST",
        "{\"id\":\"" + UUID.randomUUID() + "\",\"role\":\"" + role + "\"}")), 400, code);
  }

  @Test
  void revokingNeedsTheVersionAndDoesNotExpel() throws Exception {
    UUID id = UUID.randomUUID();
    String token = body(invite(owner, UUID.randomUUID(), id, "viewer", null)).get("token").asString();
    assertProblem(call(owner, "DELETE", path("/invitations/" + id), 5, ""), 409, "VERSION_CONFLICT");
    Person guest = person("Gala");
    ok(accept(guest, token));
    done(call(owner, "DELETE", path("/invitations/" + id), 2, ""));
    ok(send(as(guest, path("/memberships"))));
    assertThat(invitationStatus(token)).isEqualTo("accepted");
  }

  // --- Límites, contrato y registros

  @Test
  void attemptsAreLimitedPerAccountAndPerAddress() throws Exception {
    Person guest = person("Gala");
    String unknown = "y".repeat(43);
    for (int attempt = 0; attempt < 30; attempt++) {
      assertProblem(preview(new Person(guest.id(), guest.session(), "192.0.2." + attempt), unknown), 404, "INVITATION_NOT_VALID");
    }
    var limited = preview(new Person(guest.id(), guest.session(), "192.0.2.200"), unknown);
    assertProblem(limited, 429, "RATE_LIMITED");
    assertThat(Integer.parseInt(limited.headers().firstValue("Retry-After").orElseThrow())).isBetween(1, 600);

    for (int attempt = 0; attempt < 30; attempt++) {
      assertProblem(call(new Person(guest.id(), "sin-sesion", "192.0.2.201"), "POST", "/api/v1/invitations/accept",
          null, "{}"), 401, "SESSION_EXPIRED");
    }
    assertProblem(accept(new Person(owner.id(), owner.session(), "192.0.2.201"), unknown), 429, "RATE_LIMITED");
    assertProblem(accept(owner, unknown), 404, "INVITATION_NOT_VALID");
  }

  @Test
  @SuppressWarnings("unchecked")
  void responsesHaveTheFieldsOfTheContract() throws Exception {
    Map<String, Object> contract = new Yaml().load(Files.readString(Path.of("openapi/traveler-v1.yaml")));
    var schemas = (Map<String, Map<String, Object>>) ((Map<String, Object>) contract.get("components")).get("schemas");
    UUID member = member(trip);
    JsonNode created = body(invite(owner, UUID.randomUUID(), UUID.randomUUID(), "viewer", member));
    String token = created.get("token").asString();
    Person guest = person("Gala");
    Map<String, JsonNode> bodies = new java.util.HashMap<>(Map.of(
        "CreatedInvitation", created,
        "Invitation", created.get("invitation"),
        "InvitationPage", ok(send(as(owner, path("/invitations")))),
        "InvitationPreview", ok(preview(guest, token)),
        "AcceptedInvitation", ok(accept(guest, token)),
        "MembershipPage", ok(send(as(owner, path("/memberships")))),
        "Membership", membership(editor, guest),
        "PendingLink", membership(owner, guest).get("pendingLink")));
    bodies.forEach((name, body) -> assertThat(body.propertyNames()).as(name)
        .containsExactlyInAnyOrderElementsOf((List<String>) schemas.get(name).get("required")));
  }

  @Test
  void tokensNamesAndEmailsNeverReachTheLogs(CapturedOutput output) throws Exception {
    Person guest = person("Nombre-Secreto");
    String token = token(owner, "viewer", member(trip));
    ok(preview(guest, token));
    ok(accept(guest, token));
    ok(send(as(owner, path("/memberships"))));
    assertProblem(preview(owner, "no-es-un-token"), 400, "REQUEST_INVALID");
    assertProblem(invite(owner, UUID.randomUUID(), UUID.randomUUID(), "viewer", UUID.randomUUID()), 422, "REFERENCE_INVALID");
    assertThat(output.getAll()).contains("/api/v1/invitations/accept")
        .doesNotContain(token, "no-es-un-token", "Nombre-Secreto", "@example.com");
  }
}

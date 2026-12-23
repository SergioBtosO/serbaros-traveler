package com.serbaros.traveler.agenda;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.platform.ApiTestBase;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

class AgendaHttpTest extends ApiTestBase {

  private Person owner;
  private Person editor;
  private UUID trip;

  @BeforeEach
  void newTrip() throws Exception {
    owner = person("Ana");
    editor = person("Edu");
    trip = createTrip(owner, UUID.randomUUID());
    join(trip, editor, "editor");
  }

  private String path(String rest) {
    return "/" + trip + rest;
  }

  private static String entry(String time) {
    return "{'date':'2027-04-11','time':" + quoted(time) + ",'type':'activity','title':' Museo  nacional ','location':"
        + "'Centro','notes':' a\\nb '}";
  }

  private HttpResponse<String> first(String key, String body) throws Exception {
    String path = path("/experiences/" + key);
    return checked("PATCH", path, json(as(editor, "/api/v1/trips" + path).header("If-None-Match", "*"), "PATCH",
        body.replace('\'', '"')));
  }

  @Test
  void entriesAreAddedChangedAndRemovedWithTheirExperience() throws Exception {
    UUID id = UUID.randomUUID();
    UUID key = UUID.randomUUID();
    String body = "{'id':'" + id + "','entry':" + entry("09:05") + "}";
    long notes = count("SELECT count(*) FROM activity_log WHERE trip_id = ?", trip);
    JsonNode created = ok(call(editor, "POST", path("/agenda-entries"), null, key, body));
    assertThat(created.get("time").asString()).isEqualTo("09:05");
    assertThat(created.get("title").asString()).isEqualTo("Museo nacional");
    assertThat(created.get("notes").asString()).isEqualTo("a\nb");
    var repeated = call(editor, "POST", path("/agenda-entries"), null, key, body);
    assertThat(ok(repeated)).isEqualTo(created);
    assertThat(repeated.headers().firstValue("Idempotency-Replayed")).hasValue("true");
    assertProblem(call(editor, "POST", path("/agenda-entries"), null, body), 409, "ID_ALREADY_EXISTS");

    assertThat(ok(call(editor, "PUT", path("/agenda-entries/" + id), 1, entry("09:05"))).get("version").asInt()).isOne();
    JsonNode changed = ok(call(editor, "PUT", path("/agenda-entries/" + id), 1, entry(null)));
    assertThat(changed.get("time").isNull()).isTrue();
    assertThat(ok(get(owner, path("/agenda-entries/" + id)))).isEqualTo(changed);
    assertConflict(call(editor, "PUT", path("/agenda-entries/" + id), 1, entry("10:00")), "AgendaEntry", id, 2);
    for (String invalid : List.of("24:00", "9:05", "09:05:00")) {
      assertProblem(call(editor, "PUT", path("/agenda-entries/" + id), 2, entry(invalid)), 400, "REQUEST_INVALID");
    }
    ok(first("entry:" + id, "{'done':true}"));
    UUID photo = UUID.randomUUID();
    file(trip, photo, owner);
    execute("UPDATE experience SET photo_file_id = ? WHERE trip_id = ?", photo, trip);
    assertThat(ok(get(owner, path("/experiences"))).get("items").get(0).get("photo").get("fileId").asString())
        .isEqualTo(photo.toString());
    assertThat(call(editor, "DELETE", path("/agenda-entries/" + id), 2, "").statusCode()).isEqualTo(204);
    assertThat(ok(get(owner, path("/experiences"))).get("items")).isEmpty();
    assertThat(count("SELECT count(*) FROM file_deletion WHERE object_key = ?", "trips/" + photo)).isOne();
    assertProblem(get(owner, path("/agenda-entries/" + id)), 404, "RESOURCE_NOT_FOUND");
    // Como en la app, la agenda no se anota en la bitácora.
    assertThat(count("SELECT count(*) FROM activity_log WHERE trip_id = ?", trip)).isEqualTo(notes);
  }

  @Test
  void anExperienceKeepsItsVersionWhenEmptied() throws Exception {
    UUID item = UUID.randomUUID();
    String path = path("/experiences/booking:" + item);
    JsonNode none = ok(get(owner, path));
    assertThat(none.get("version").isNull()).isTrue();
    var saved = first("booking:" + item.toString().toUpperCase(Locale.ROOT), "{'rating':5,'review':' Bien '}");
    assertThat(saved.headers().firstValue("ETag")).hasValue("\"1\"");
    assertThat(ok(saved).get("itemKey").asString()).isEqualTo("booking:" + item);
    assertThat(ok(saved).get("review").asString()).isEqualTo("Bien");
    JsonNode emptied = ok(call(editor, "PATCH", path, 1, "{'rating':null,'review':''}"));
    assertThat(emptied.get("version").asInt()).isEqualTo(2);
    assertThat(ok(get(owner, path("/experiences"))).get("items")).hasSize(1);
    assertThat(assertProblem(first("booking:" + item, "{'done':true}"), 409, "VERSION_CONFLICT").get("aggregate")
        .get("currentVersion").asInt()).isEqualTo(2);
    for (String invalid : List.of("{'rating':6}", "{'done':null}", "{'review':null}", "{'photo':null}")) {
      assertProblem(call(editor, "PATCH", path, 2, invalid), 400, "REQUEST_INVALID");
    }
    assertProblem(get(owner, path("/experiences/BOOKING:" + item)), 400, "REQUEST_INVALID");
    assertProblem(get(owner, path("/experiences/booking:" + item + ":1")), 400, "REQUEST_INVALID");
  }

  @Test
  void listsGoByPages() throws Exception {
    Set<String> keys = new TreeSet<>();
    for (int index = 0; index < 5; index++) {
      UUID id = UUID.randomUUID();
      String key = index % 2 == 0 ? "night:" + id + ":" + id + ":" + index : "leg:" + id + ":" + id;
      ok(first(key, "{}"));
      keys.add(key);
      ok(call(editor, "POST", path("/agenda-entries"), null, "{'id':'" + id + "','entry':" + entry("10:00") + "}"));
    }
    for (String list : List.of("/experiences", "/agenda-entries")) {
      List<String> seen = new ArrayList<>();
      String cursor = "";
      do {
        JsonNode page = ok(get(owner, path(list + "?limit=2" + cursor)));
        page.get("items").forEach(item -> seen.add(item.get(list.startsWith("/e") ? "itemKey" : "id").asString()));
        cursor = page.get("nextCursor").isNull() ? null : "&cursor=" + page.get("nextCursor").asString();
      } while (cursor != null);
      assertThat(seen).hasSize(5).doesNotHaveDuplicates();
      if (list.startsWith("/e")) {
        assertThat(seen).containsExactlyInAnyOrderElementsOf(keys);
      }
      assertProblem(get(owner, path(list + "?cursor=bmFkYQ")), 400, "REQUEST_INVALID");
    }
  }

  @Test
  void aTripHasAtMostTwoThousandEntriesAndExperiences() throws Exception {
    execute("INSERT INTO agenda_entry (trip_id, id, date, type, title) SELECT ?, uuidv7(), '2027-04-11', 'note', 'x'"
        + " FROM generate_series(1, 2000)", trip);
    execute("INSERT INTO experience (trip_id, item_key) SELECT ?, 'entry:' || uuidv7() FROM generate_series(1, 2000)",
        trip);
    assertProblem(call(editor, "POST", path("/agenda-entries"), null,
        "{'id':'" + UUID.randomUUID() + "','entry':" + entry(null) + "}"), 409, "COLLECTION_LIMIT_REACHED");
    assertProblem(first("entry:" + UUID.randomUUID(), "{'done':true}"), 409, "COLLECTION_LIMIT_REACHED");
  }
}

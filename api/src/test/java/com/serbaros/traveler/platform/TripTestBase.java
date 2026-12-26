package com.serbaros.traveler.platform;

import com.serbaros.travelertest.TestDatabase;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.SQLException;
import java.util.UUID;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Viajes con cuentas y roles, creados en la base de datos. Cada prueba tiene los suyos. */
public abstract class TripTestBase extends HttpTestBase {

  private static final String DATABASE = "test"; // El nombre por defecto de Testcontainers.
  private static int lastAddress;

  /** Una cuenta con su sesión abierta. */
  public record Person(UUID id, String session, String address) {

    public String email() {
      return id + "@example.com";
    }
  }

  protected static Person person(String name) throws Exception {
    lastAddress++;
    var person = new Person(UUID.randomUUID(), (UUID.randomUUID() + "-" + UUID.randomUUID()).substring(0, 43),
        "203.0.113." + lastAddress % 250);
    execute("INSERT INTO user_account (id, issuer, subject, display_name, email) VALUES (?, 'https://idp.test', ?, ?, ?)",
        person.id(), "sub-" + person.id(), name, person.email());
    execute("INSERT INTO auth_session (token_hash, user_id, idle_expires_at, expires_at)"
        + " VALUES (?, ?, now() + interval '1 day', now() + interval '1 day')", sha256(person.session()), person.id());
    return person;
  }

  /** Con {@code owner} como único miembro y una ruta vacía. */
  protected static UUID trip(Person owner) throws SQLException {
    UUID trip = UUID.randomUUID();
    execute("INSERT INTO trip (id, title, members_min, members_max, base_currency, fields_config, created_by)"
        + " VALUES (?, 'Viaje ficticio', 1, 9, 'EUR', '{\"birthDate\":\"optional\",\"document\":\"optional\","
        + "\"city\":\"optional\",\"country\":\"optional\",\"phone\":\"optional\",\"email\":\"optional\"}', ?)",
        trip, owner.id());
    execute("WITH plan AS (INSERT INTO trip_plan (trip_id, agenda_route_id, budget_tier, display_currency, route_style)"
        + " VALUES (?, ?, 'mid', 'EUR', '{\"curveStyle\":\"arc\",\"dashStyle\":\"solid\",\"width\":2,\"curvature\":35,"
        + "\"colorMode\":\"custom\",\"color\":\"#38bdf8\",\"opacity\":1,\"showArrows\":true,\"showRoutes\":true}')"
        + " RETURNING trip_id, agenda_route_id), gate AS (INSERT INTO booking_gate (trip_id) SELECT trip_id FROM plan)"
        + " INSERT INTO route (trip_id, id, position, name) SELECT trip_id, agenda_route_id, 0, 'Ruta 1' FROM plan",
        trip, UUID.randomUUID());
    join(trip, owner, "owner");
    return trip;
  }

  protected static void join(UUID trip, Person person, String role) throws SQLException {
    execute("INSERT INTO trip_membership (trip_id, user_id, role) VALUES (?, ?, ?)", trip, person.id(), role);
  }

  /** Un integrante del viaje, sin cuenta. */
  protected static UUID member(UUID trip) throws SQLException {
    UUID member = UUID.randomUUID();
    execute("INSERT INTO trip_member (trip_id, id, position, name, role, status, color, lives_in) VALUES (?, ?,"
        + " (SELECT count(*) FROM trip_member WHERE trip_id = ?), 'Integrante', 'traveler', 'confirmed', '#123456',"
        + " 'none')", trip, member, trip);
    return member;
  }

  /** Un archivo ya subido, sin enlazar. Su clave es {@code trips/<id>}. */
  protected static void file(UUID trip, UUID file, Person uploadedBy) throws SQLException {
    execute("INSERT INTO file_object (trip_id, id, purpose, mime_type, size_bytes, object_key, status, uploaded_by,"
        + " verified_at, sha256) VALUES (?, ?, 'booking-receipt', 'application/pdf', 1000, ?, 'ready', ?, now(),"
        + " sha256('x'))",
        trip, file, "trips/" + file, uploadedBy.id());
  }

  protected HttpRequest.Builder as(Person person, String path) {
    return anonymous(path).header("X-Forwarded-For", person.address())
        .header("Cookie", "__Host-traveler_session=" + person.session());
  }

  protected static JsonNode body(HttpResponse<String> response) {
    return JsonMapper.shared().readTree(response.body());
  }

  protected static byte[] sha256(String value) throws Exception {
    return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.US_ASCII));
  }

  protected static int execute(String sql, Object... values) throws SQLException {
    try (var connection = TestDatabase.api(DATABASE); var statement = connection.prepareStatement(sql)) {
      for (int index = 0; index < values.length; index++) {
        statement.setObject(index + 1, values[index]);
      }
      return statement.executeUpdate();
    }
  }

  protected static long count(String sql, Object... values) throws SQLException {
    try (var connection = TestDatabase.migrator(DATABASE); var statement = connection.prepareStatement(sql)) {
      for (int index = 0; index < values.length; index++) {
        statement.setObject(index + 1, values[index]);
      }
      try (var rows = statement.executeQuery()) {
        rows.next();
        return rows.getLong(1);
      }
    }
  }

  protected static String column(String sql, Object... values) throws SQLException {
    try (var connection = TestDatabase.migrator(DATABASE); var statement = connection.prepareStatement(sql)) {
      for (int index = 0; index < values.length; index++) {
        statement.setObject(index + 1, values[index]);
      }
      try (var rows = statement.executeQuery()) {
        rows.next();
        return rows.getString(1);
      }
    }
  }

  protected static long audited(String action, String outcome, Person actor, UUID trip, UUID target)
      throws SQLException {
    return count("SELECT count(*) FROM security_audit_event WHERE action = ? AND outcome = ? AND actor_user_id = ?"
        + " AND trip_id = ? AND target_id IS NOT DISTINCT FROM ? AND correlation_id IS NOT NULL",
        action, outcome, actor.id(), trip, target);
  }
}

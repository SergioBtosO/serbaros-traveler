package com.serbaros.traveler.database;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.serbaros.travelertest.TestDatabase;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Los plazos de D-111 (04, §4), con una fila a cada lado del límite. */
class PurgeTest {

  private static final String DATABASE = "purge";
  private static final String USER = "a0000000-0000-4000-8000-000000000001";
  private static final String TRIP = "10000000-0000-4000-8000-000000000001";
  private static final String HASH = "sha256(random()::text::bytea)";
  private static final List<String> PURGED = List.of("login_attempt", "auth_session", "revoked_session",
      "idempotency_key", "geocode_cache", "trip_invitation", "security_audit_event", "removal_log");

  @BeforeAll
  static void create() throws Exception {
    TestDatabase.create(DATABASE);
    TestDatabase.migrate(DATABASE);
    try (var connection = TestDatabase.migrator(DATABASE)) {
      connection.setAutoCommit(false);
      run(connection, FullTrip.SQL);
      for (String table : PURGED) {
        run(connection, "DELETE FROM " + table);
      }
      connection.commit();
    }
  }

  @Test
  void onlyWhatIsPastItsLimitGoes() throws Exception {
    try (var connection = TestDatabase.migrator(DATABASE)) {
      for (String side : List.of(" - interval '1 minute'", " + interval '1 minute'")) {
        run(connection, "INSERT INTO login_attempt (state_hash, browser_hash, purpose, created_at, expires_at, nonce,"
            + " code_verifier, return_to) VALUES (" + HASH + ", sha256('b'), 'login', now() - interval '9 minutes',"
            + " now()" + side + ", 'n', 'v', '/')");
        run(connection, "INSERT INTO revoked_session (token_hash, expires_at) VALUES (" + HASH + ", now()" + side + ")");
        run(connection, "INSERT INTO idempotency_key (user_id, key, operation, request_sha256, expires_at) VALUES ('"
            + USER + "', gen_random_uuid(), 'prueba', sha256('x'), now()" + side + ")");
        run(connection, "INSERT INTO geocode_cache (query_key, results, expires_at) VALUES (" + HASH + ", '[]', now()"
            + side + ")");
        run(connection, "INSERT INTO trip_invitation (trip_id, id, token_hash, role, expires_at) VALUES ('" + TRIP
            + "', gen_random_uuid(), " + HASH + ", 'viewer', now() - interval '30 days'" + side + ")");
        run(connection, "INSERT INTO security_audit_event (action, outcome, at)"
            + " VALUES ('prueba', 'success', now() - interval '12 months'" + side + ")");
        run(connection, "INSERT INTO removal_log (kind, trip_id, occurred_at, sent_at) VALUES ('trip_deleted',"
            + " gen_random_uuid(), now() - interval '35 days'" + side + ", now())");
      }
      // Una caduca por falta de uso, otra por antigüedad y la tercera sigue.
      session(connection, "now() - interval '1 minute'", "now() + interval '1 day'");
      session(connection, "now() - interval '1 minute'", "now() - interval '1 minute'");
      session(connection, "now() + interval '1 minute'", "now() + interval '1 minute'");
      // Sin enviar: hace falta para restaurar, por antiguo que sea.
      run(connection, "INSERT INTO removal_log (kind, user_id, occurred_at)"
          + " VALUES ('account_deleted', gen_random_uuid(), now() - interval '90 days')");
    }
    String untouched = untouched();
    for (int time = 0; time < 2; time++) { // Repetirla no cambia nada.
      try (var backup = TestDatabase.backup(DATABASE)) {
        run(backup, "SELECT purge_expired()");
      }
      for (String table : PURGED) {
        assertThat(count(table)).as(table).isEqualTo(table.equals("removal_log") ? 2 : 1);
      }
      assertThat(count("removal_log WHERE sent_at IS NULL")).isOne();
    }
    assertThat(untouched()).isEqualTo(untouched);
  }

  @Test
  void theApiCannotPurgeAndTheBackupUserCannotDelete() throws Exception {
    try (var api = TestDatabase.api(DATABASE); var backup = TestDatabase.backup(DATABASE)) {
      assertThatThrownBy(() -> run(api, "SELECT purge_expired()")).hasMessageContaining("permission denied");
      assertThatThrownBy(() -> run(backup, "DELETE FROM security_audit_event"))
          .hasMessageContaining("permission denied");
    }
  }

  private static void session(Connection connection, String idle, String end) throws SQLException {
    run(connection, "INSERT INTO auth_session (token_hash, user_id, created_at, last_seen_at, idle_expires_at,"
        + " expires_at) VALUES (" + HASH + ", '" + USER + "', now() - interval '1 hour', now() - interval '1 hour', "
        + idle + ", " + end + ")");
  }

  private static String untouched() throws SQLException {
    return count("trip") + " " + count("trip_member") + " " + count("user_account") + " " + count("booking_item");
  }

  private static void run(Connection connection, String sql) throws SQLException {
    try (var statement = connection.createStatement()) {
      statement.execute(sql);
    }
  }

  private static long count(String from) throws SQLException {
    try (var connection = TestDatabase.migrator(DATABASE);
        var statement = connection.createStatement();
        var rows = statement.executeQuery("SELECT count(*) FROM " + from)) {
      rows.next();
      return rows.getLong(1);
    }
  }
}

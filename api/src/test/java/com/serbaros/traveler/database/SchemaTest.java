package com.serbaros.traveler.database;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.serbaros.travelertest.TestDatabase;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * Lo que PostgreSQL debe garantizar por sí solo ({@code 02-modelo-relacional.md}, §10 y §11), con el
 * usuario de la API y un viaje completo. Cada prueba se deshace al terminar.
 */
class SchemaTest {

  private static final String TRIP = "'10000000-0000-4000-8000-000000000001'";
  private static final String ANA = "'30000000-0000-4000-8000-000000000001'";
  private static final String CARLA = "'30000000-0000-4000-8000-000000000003'";

  private Connection connection;

  @BeforeAll
  static void ownDatabase() throws SQLException {
    TestDatabase.create("schema_test");
    TestDatabase.migrate("schema_test");
  }

  @BeforeEach
  void loadTrip() throws Exception {
    connection = TestDatabase.api("schema_test");
    connection.setAutoCommit(false);
    run(FullTrip.SQL);
    run("SET CONSTRAINTS ALL IMMEDIATE");
  }

  @AfterEach
  void discard() throws SQLException {
    connection.rollback();
    connection.close();
  }

  // --- Borrados

  @Test
  void deletingATripRemovesEverythingInIt() throws SQLException {
    List<String> tables = column("SELECT table_name FROM information_schema.columns WHERE column_name = 'trip_id' "
        + "AND table_schema = 'public' AND table_name NOT IN ('security_audit_event', 'removal_log')");
    assertThat(tables).hasSizeGreaterThan(20).allSatisfy(table ->
        assertThat(count(table)).as("el viaje de prueba debe tener filas en %s", table).isPositive());

    run("DELETE FROM trip WHERE id = " + TRIP);

    assertThat(tables).allSatisfy(table -> assertThat(count(table)).as(table).isZero());
    assertThat(count("user_account")).isEqualTo(2);
  }

  @ParameterizedTest
  @CsvSource({
      "f0000000-0000-4000-8000-000000000001, trip, cover_file_id",
      "f0000000-0000-4000-8000-000000000002, booking_item, receipt_file_id",
      "f0000000-0000-4000-8000-000000000003, payment, receipt_file_id",
      "f0000000-0000-4000-8000-000000000004, experience, photo_file_id",
  })
  void deletingAFileOnlyClearsItsColumn(String file, String table, String column) throws SQLException {
    run("DELETE FROM file_object WHERE id = '" + file + "'");
    assertThat(column("SELECT " + column + " FROM " + table)).containsOnlyNulls().hasSize(1);
  }

  /** Sin la lista de columnas, PostgreSQL anularía también {@code trip_id}. */
  @Test
  void everyCompositeSetNullNamesItsColumn() throws SQLException {
    assertThat(column("SELECT conname FROM pg_constraint WHERE contype = 'f' AND confdeltype = 'n' "
        + "AND cardinality(conkey) > 1")).hasSize(7);
    assertThat(column("SELECT conname FROM pg_constraint WHERE contype = 'f' AND confdeltype = 'n' "
        + "AND cardinality(conkey) > 1 AND confdelsetcols IS NULL")).isEmpty();
  }

  /** Los pasos 1 a 3 de la purga ({@code 02}, §8). */
  @Test
  void purgesAPendingReceipt() throws SQLException {
    run("UPDATE booking_item SET receipt_file_id = NULL, receipt_name = '', version = version + 1");
    run("INSERT INTO file_deletion (object_key, delete_after) SELECT object_key, now() FROM file_object "
        + "WHERE status = 'pending'");
    run("DELETE FROM file_object WHERE status = 'pending'");
    assertThat(column("SELECT version FROM booking_item")).containsExactly("2");
    assertThat(column("SELECT object_key FROM file_deletion")).containsExactly("k2");
  }

  @Test
  void anOriginWithResidentsStays() throws SQLException {
    assertViolation("trip_member_trip_id_origin_id_fkey", "DELETE FROM trip_origin");
    run("UPDATE trip_member SET lives_in = 'none', origin_id = NULL");
    run("DELETE FROM trip_origin");
  }

  /** Cada relación con historial basta por sí sola para impedirlo (D-16). */
  @ParameterizedTest
  @ValueSource(strings = {
      "UPDATE booking_item SET payer_member_id = %s",
      "UPDATE booking_item_participant SET member_id = %s WHERE position = 0",
      "UPDATE payment SET from_member_id = %s",
      "UPDATE payment SET to_member_id = %s",
      "UPDATE fund_contribution SET member_id = %s",
  })
  void aMemberWithHistoryStays(String reference) throws SQLException {
    run(reference.formatted(CARLA));
    assertViolation("_fkey", "DELETE FROM trip_member WHERE id = " + CARLA);
  }

  @Test
  void anAccountOrAnInvitationDoNotKeepAMember() throws SQLException {
    run("DELETE FROM trip_member WHERE id = " + CARLA);
    assertThat(column("SELECT proposed_member_id FROM trip_membership")).containsOnlyNulls().hasSize(2);
    assertThat(column("SELECT member_id FROM trip_invitation")).containsExactly((String) null);
  }

  /** Bruno se va: se borra su membresía y lo demás queda sin autor ({@code 04}, §4). */
  @Test
  void deletingAnAccountKeepsTheGroupsData() throws SQLException {
    String bruno = "'a0000000-0000-4000-8000-000000000002'";
    assertViolation("trip_membership_user_id_fkey", "DELETE FROM user_account WHERE id = " + bruno);
    run("DELETE FROM trip_membership WHERE user_id = " + bruno);
    run("DELETE FROM user_account WHERE id = " + bruno);
    assertThat(column("SELECT created_by FROM fund_contribution")).containsExactly((String) null);
    assertThat(column("SELECT 1 FROM file_object WHERE uploaded_by IS NULL")).hasSize(2);
    assertThat(count("trip_user_state")).isZero();
  }

  // --- Rutas

  @Test
  void aFourthRouteIsImpossible() throws SQLException {
    String route = "INSERT INTO route (trip_id, id, position, name) VALUES (" + TRIP + ", gen_random_uuid(), %d, 'x')";
    run(route.formatted(2));
    assertViolation("route_position_check", route.formatted(3));
    assertViolation("route_trip_id_position_key", route.formatted(2));
  }

  @Test
  void theAgendaRouteCannotDisappear() {
    assertViolation("trip_plan_agenda_route_fkey", "DELETE FROM route WHERE position = 0");
  }

  @Test
  void routesCanSwapPositions() throws SQLException {
    run("UPDATE route SET position = 1 - position");
  }

  // --- Valores

  @ParameterizedTest
  @CsvSource(delimiter = '|', value = {
      "amount_minor     | UPDATE booking_item SET cost_minor = 9007199254740992",
      "cost_minor       | UPDATE booking_item SET cost_minor = -1",
      "currency_code    | UPDATE trip SET base_currency = 'XXX'",
      "rate_part        | UPDATE payment SET rate_num = 0",
      "rate_part        | UPDATE payment SET rate_num = 1000000000000000000",
      "payment_check    | UPDATE payment SET to_member_id = from_member_id",
      "payment_rate_to  | UPDATE payment SET rate_to = 'USD'",
      "payment_rate_from_check | UPDATE payment SET amount_currency = 'USD', rate_from = 'COP'",
      "fund_contribution_rate_check | UPDATE fund_contribution SET amount_currency = 'USD', rate_from = 'COP'",
      "fund_contribution_rate_check | UPDATE fund_contribution SET rate_to = 'USD'",
      "trip_exchange_rate_currency | UPDATE trip_exchange_rate SET currency = 'EUR'",
      "trip_check       | UPDATE trip SET start_date = '2027-04-10', end_date = '2027-04-09'",
      "trip_check       | UPDATE trip SET members_max = 100",
      "trip_check       | UPDATE trip SET goal_scope = NULL",
      "trip_title       | UPDATE trip SET title = '   '",
      "fields_config    | UPDATE trip SET fields_config = fields_config - 'email'",
      "fields_config    | UPDATE trip SET fields_config = jsonb_set(fields_config, '{otro}', '\"optional\"')",
      "fields_config    | UPDATE trip SET fields_config = jsonb_set(fields_config, '{email}', 'null')",
      "fields_config    | UPDATE trip SET fields_config = '[]'",
      "trip_member_check | UPDATE trip_member SET lives_in = 'origin' WHERE position = 1",
      "hex_color        | UPDATE trip_member SET color = 'red'",
      "types_check      | UPDATE trip_group SET types = '{}'",
      "types_check      | UPDATE trip_group SET types = '{couple,otro}'",
      "route_stop_check | UPDATE route_stop SET lodging_currency = NULL",
      "booking_item_check | UPDATE booking_item SET payer_kind = 'fund'",
      "booking_item_check | UPDATE booking_item SET participants_mode = 'auto'",
      "booking_item_check | UPDATE booking_item SET rate_from = 'EUR'",
      "booking_item_check | UPDATE booking_item SET source_kind = 'leg'",
      "url_check        | UPDATE booking_item SET url = 'javascript:alert(1)'",
      "participant_check | UPDATE booking_item_participant SET exact_minor = 1",
      "trip_membership_check | UPDATE trip_membership SET proposed_member_id = member_id WHERE role = 'owner'",
      "trip_invitation_role | UPDATE trip_invitation SET role = 'owner'",
      "trip_invitation_check | UPDATE trip_invitation SET status = 'accepted'",
  })
  void rejects(String constraint, String sql) {
    assertViolation(constraint, sql);
  }

  /** 200 emojis son 200 caracteres Unicode, aunque Java cuente 400. */
  @Test
  void textLimitsCountUnicodeCharacters() throws SQLException {
    run("UPDATE trip SET title = '" + "🧳".repeat(200) + "'");
    assertViolation("trip_title", "UPDATE trip SET title = '" + "🧳".repeat(201) + "'");
  }

  @Test
  void acceptsTheLimits() throws SQLException {
    run("UPDATE booking_item SET cost_minor = 9007199254740991");
    run("UPDATE payment SET rate_num = 999999999999999999");
    assertThat(column("SELECT lodging_minor FROM route_stop")).containsExactly("0"); // gratis, no nulo
  }

  // --- Referencias entre viajes y archivos

  @Test
  void nothingPointsToAnotherTrip() throws SQLException {
    String other = "'10000000-0000-4000-8000-000000000002'";
    run("INSERT INTO trip (id, title, members_min, members_max, base_currency, fields_config) SELECT " + other
        + ", 'Otro', 1, 2, 'EUR', fields_config FROM trip");
    run("INSERT INTO trip_membership (trip_id, user_id, role) SELECT " + other + ", id, 'owner' FROM user_account "
        + "WHERE subject = 'ana'");
    assertViolation("trip_membership_trip_id_member_id_fkey",
        "UPDATE trip_membership SET member_id = " + ANA + " WHERE trip_id = " + other);
    assertViolation("trip_cover_file_fkey",
        "UPDATE trip SET cover_file_id = 'f0000000-0000-4000-8000-000000000004' WHERE id = " + other);
  }

  @Test
  void aFileHasASingleLink() {
    assertViolation("booking_item_receipt_file_key",
        "INSERT INTO booking_item (trip_id, id, category, title, status, cost_minor, cost_currency, payer_kind, "
            + "participants_mode, split_kind, receipt_file_id) SELECT trip_id, gen_random_uuid(), category, title, "
            + "status, 1, 'EUR', 'none', 'auto', 'equal', receipt_file_id FROM booking_item");
  }

  // --- Permisos del usuario de la API

  @Test
  void auditIsInsertOnly() throws SQLException {
    run("INSERT INTO security_audit_event (action, outcome) VALUES ('trip_deleted', 'success')");
    for (String sql : List.of("SELECT 1 FROM security_audit_event", "DELETE FROM security_audit_event",
        "UPDATE security_audit_event SET outcome = 'x'", "TRUNCATE security_audit_event")) {
      assertFailure("42501", sql);
    }
  }

  @ParameterizedTest
  @ValueSource(strings = {"SELECT 1 FROM flyway_schema_history", "CREATE TABLE mine (id integer)",
      "ALTER TABLE trip ADD COLUMN mine integer", "DROP TABLE trip", "TRUNCATE trip CASCADE"})
  void theApiCannotTouchTheSchema(String sql) {
    assertFailure("42501", sql);
  }

  // --- Apoyo

  private void assertViolation(String constraint, String sql) {
    assertThatThrownBy(() -> attempt(sql)).isInstanceOf(SQLException.class)
        .satisfies(failure -> assertThat(((SQLException) failure).getSQLState()).startsWith("23"))
        .hasMessageContaining(constraint);
  }

  private void assertFailure(String state, String sql) {
    assertThatThrownBy(() -> attempt(sql))
        .isInstanceOfSatisfying(SQLException.class, failure -> assertThat(failure.getSQLState()).isEqualTo(state));
  }

  /** Con un punto de guardado, la transacción sigue sirviendo después del error. */
  private void attempt(String sql) throws SQLException {
    var savepoint = connection.setSavepoint();
    try {
      run(sql);
    } catch (SQLException failure) {
      connection.rollback(savepoint);
      throw failure;
    }
  }

  private void run(String sql) throws SQLException {
    try (var statement = connection.createStatement()) {
      statement.execute(sql);
    }
  }

  private int count(String table) throws SQLException {
    return Integer.parseInt(column("SELECT count(*) FROM " + table).getFirst());
  }

  private List<String> column(String sql) throws SQLException {
    try (var statement = connection.createStatement(); var rows = statement.executeQuery(sql)) {
      List<String> values = new ArrayList<>();
      while (rows.next()) {
        values.add(rows.getString(1));
      }
      return values;
    }
  }
}

package com.serbaros.traveler.database;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.serbaros.travelertest.TestDatabase;
import java.sql.SQLException;
import org.junit.jupiter.api.Test;

/** Ensayos de despliegue: repetir, fallar a medias, y copiar y restaurar. */
class MigrationTest {

  private static final String ROWS = """
      SELECT string_agg(table_name || '=' || (xpath('/row/c/text()', query_to_xml(
          format('SELECT count(*) AS c FROM %I', table_name), false, true, '')))[1]::text, ' ' ORDER BY table_name)
      FROM information_schema.tables WHERE table_schema = 'public'""";

  @Test
  void migratingAgainChangesNothing() throws Exception {
    TestDatabase.create("again");
    TestDatabase.migrate("again");
    load("again");
    String before = query("again", ROWS);
    TestDatabase.migrate("again");
    assertThat(query("again", ROWS)).isEqualTo(before);
  }

  /** Reescribir una tabla grande puede tardar: los límites de espera de la API no son para la migración. */
  @Test
  void migratingHasNoTimeLimits() throws Exception {
    TestDatabase.create("limits");
    TestDatabase.migrate("limits", "--spring.flyway.locations=classpath:db/migration,classpath:db/limits");
  }

  /** PostgreSQL admite DDL en la transacción: una migración fallida no deja nada a medias. */
  @Test
  void aFailedMigrationLeavesNoTrace() throws Exception {
    TestDatabase.create("broken");
    TestDatabase.migrate("broken");
    load("broken");
    assertThatThrownBy(() -> TestDatabase.migrate("broken",
        "--spring.flyway.locations=classpath:db/migration,classpath:db/broken"))
        .hasStackTraceContaining("division by zero");
    assertThat(query("broken", "SELECT to_regclass('half_done')")).isNull();
    assertThat(query("broken", "SELECT count(*) FROM user_account WHERE display_name = 'cambiado'")).isEqualTo("0");
    TestDatabase.migrate("broken"); // La versión anterior sigue siendo válida.
  }

  /** Ensayo con pg_dump, que es lo que usa la copia de Coolify. El completo, con archivos, es backup/rehearsal.sh. */
  @Test
  void aBackupRestoresTheSameSchemaAndRows() throws Exception {
    TestDatabase.create("source");
    TestDatabase.migrate("source");
    load("source");
    TestDatabase.create("restored");
    TestDatabase.shell("pg_dump -U traveler_migrator -Fc source > /tmp/source.dump"
        + " && pg_restore -U traveler_migrator --exit-on-error -d restored /tmp/source.dump");

    assertThat(query("restored", ROWS)).isEqualTo(query("source", ROWS)).contains("booking_item=1");
    assertThat(schema("restored")).isEqualTo(schema("source")).contains("SET NULL (receipt_file_id)")
        .contains("GRANT INSERT ON TABLE public.security_audit_event TO traveler_api");
    TestDatabase.migrate("restored"); // Flyway reconoce el historial restaurado.
  }

  private static void load(String database) throws SQLException {
    try (var connection = TestDatabase.migrator(database); var statement = connection.createStatement()) {
      connection.setAutoCommit(false);
      statement.execute(FullTrip.SQL);
      connection.commit();
    }
  }

  private static String query(String database, String sql) throws SQLException {
    try (var connection = TestDatabase.migrator(database);
        var statement = connection.createStatement();
        var rows = statement.executeQuery(sql)) {
      rows.next();
      return rows.getString(1);
    }
  }

  /** {@code \restrict} lleva una clave distinta en cada volcado. */
  private static String schema(String database) throws Exception {
    return TestDatabase.shell("pg_dump -U traveler_migrator --schema-only " + database + " | grep -v restrict");
  }
}

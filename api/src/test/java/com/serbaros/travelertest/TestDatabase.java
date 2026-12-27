package com.serbaros.travelertest;

import com.serbaros.traveler.TravelerApplication;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.containers.Container.ExecResult;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

/**
 * Un PostgreSQL real para todas las pruebas, preparado como en un despliegue: el script de usuarios y
 * después el comando {@code migrate}. Testcontainers lo borra al terminar.
 */
public final class TestDatabase {

  private static final String PASSWORD = "only-for-tests";
  private static final PostgreSQLContainer POSTGRES = start();

  static {
    migrate(POSTGRES.getDatabaseName());
  }

  private TestDatabase() {}

  public static void register(DynamicPropertyRegistry registry) {
    registry.add("TRAVELER_DB_URL", () -> url(POSTGRES.getDatabaseName()));
    registry.add("TRAVELER_DB_PASSWORD", () -> PASSWORD);
  }

  /** Conexión con el usuario de la API. */
  public static Connection api(String database) throws SQLException {
    return DriverManager.getConnection(url(database), "traveler_api", PASSWORD);
  }

  /** Conexión con el usuario de las copias. */
  public static Connection backup(String database) throws SQLException {
    return DriverManager.getConnection(url(database), "traveler_backup", PASSWORD);
  }

  public static Connection migrator(String database) throws SQLException {
    return DriverManager.getConnection(url(database), "traveler_migrator", PASSWORD);
  }

  /** Base de datos vacía en la misma instancia. */
  public static void create(String database) throws SQLException {
    try (var admin = DriverManager.getConnection(
            url(POSTGRES.getDatabaseName()), POSTGRES.getUsername(), POSTGRES.getPassword());
        var statement = admin.createStatement()) {
      statement.execute("CREATE DATABASE " + database + " OWNER traveler_migrator");
    }
  }

  public static void migrate(String database, String... extra) {
    String[] arguments = new String[extra.length + 4];
    arguments[0] = "migrate";
    arguments[1] = "--spring.profiles.active=test";
    arguments[2] = "--TRAVELER_DB_URL=" + url(database);
    arguments[3] = "--TRAVELER_DB_MIGRATOR_PASSWORD=" + PASSWORD;
    System.arraycopy(extra, 0, arguments, 4, extra.length);
    TravelerApplication.main(arguments);
  }

  /** Ejecuta un comando dentro del contenedor y exige que termine bien. */
  public static String shell(String command) throws IOException, InterruptedException {
    ExecResult result = POSTGRES.execInContainer("sh", "-c", command);
    if (result.getExitCode() != 0) {
      throw new IllegalStateException(result.getStderr());
    }
    return result.getStdout();
  }

  /** Lo que ha escrito el propio PostgreSQL. */
  public static String serverLog() {
    return POSTGRES.getLogs();
  }

  private static String url(String database) {
    return "jdbc:postgresql://" + POSTGRES.getHost() + ":" + POSTGRES.getMappedPort(5432) + "/" + database;
  }

  private static PostgreSQLContainer start() {
    try {
      var image = DockerImageName.parse(Files.readString(Path.of("src/test/resources/postgres-image.txt")).strip())
          .asCompatibleSubstituteFor("postgres");
      var postgres = new PostgreSQLContainer(image)
          .withEnv("TRAVELER_MIGRATOR_PASSWORD", PASSWORD)
          .withEnv("TRAVELER_API_PASSWORD", PASSWORD)
          .withEnv("TRAVELER_BACKUP_PASSWORD", PASSWORD)
          .withCopyFileToContainer(
              MountableFile.forHostPath("db/01-roles.sh"), "/docker-entrypoint-initdb.d/01-roles.sh");
      postgres.start();
      return postgres;
    } catch (IOException failure) {
      throw new UncheckedIOException(failure);
    }
  }
}

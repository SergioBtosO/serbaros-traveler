import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import java.util.stream.Stream;
import org.flywaydb.core.Flyway;
import org.jooq.Constants;
import org.jooq.codegen.GenerationTool;
import org.jooq.meta.jaxb.Configuration;
import org.jooq.meta.jaxb.Database;
import org.jooq.meta.jaxb.Generate;
import org.jooq.meta.jaxb.Generator;
import org.jooq.meta.jaxb.Jdbc;
import org.jooq.meta.jaxb.Logging;
import org.jooq.meta.jaxb.Target;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

/**
 * Genera las clases de jOOQ contra un PostgreSQL temporal con las migraciones aplicadas. Maven lo
 * ejecuta como archivo suelto antes de compilar. Si nada ha cambiado desde la última vez, no arranca Docker.
 */
class GenerateSchema {

  public static void main(String[] arguments) throws Exception {
    Path project = Path.of(arguments[0]);
    Path output = Path.of(arguments[1]);
    Path migrations = project.resolve("src/main/resources/db/migration");
    Path roles = project.resolve("db/01-roles.sh");
    Path image = project.resolve("src/test/resources/postgres-image.txt");

    Path stamp = output.resolveSibling("jooq.sha256");
    String inputs = fingerprint(migrations, roles, image,
        project.resolve("src/codegen/java/GenerateSchema.java"));
    if (Files.isDirectory(output) && Files.exists(stamp) && Files.readString(stamp).equals(inputs)) {
      return;
    }
    Files.deleteIfExists(stamp);

    var name = DockerImageName.parse(Files.readString(image).strip()).asCompatibleSubstituteFor("postgres");
    try (var postgres = new PostgreSQLContainer(name)
        .withEnv("TRAVELER_MIGRATOR_PASSWORD", "codegen")
        .withEnv("TRAVELER_API_PASSWORD", "codegen")
        .withEnv("TRAVELER_BACKUP_PASSWORD", "codegen")
        .withCopyFileToContainer(MountableFile.forHostPath(roles), "/docker-entrypoint-initdb.d/01-roles.sh")) {
      postgres.start();
      Flyway.configure()
          .dataSource(postgres.getJdbcUrl(), "traveler_migrator", "codegen")
          .locations("filesystem:" + migrations)
          .load()
          .migrate();
      GenerationTool.generate(configuration(postgres.getJdbcUrl(), output));
    }
    Files.writeString(stamp, inputs);
  }

  private static Configuration configuration(String url, Path output) {
    return new Configuration()
        .withLogging(Logging.WARN)
        .withJdbc(new Jdbc().withUrl(url).withUser("traveler_migrator").withPassword("codegen"))
        .withGenerator(new Generator()
            .withDatabase(new Database()
                .withInputSchema("public")
                .withOutputSchemaToDefault(true)
                .withExcludes("flyway_schema_history")
                .withIncludeRoutines(false)
                // Los dominios se generan como su tipo base: currency_code es String.
                .withIncludeDomains(false))
            .withGenerate(new Generate()
                .withGeneratedAnnotation(false)
                // Sin clase global Tables ni caminos de una tabla a otra: saltarían de módulo (BR-2).
                .withGlobalTableReferences(false)
                .withImplicitJoinPathsToOne(false)
                .withImplicitJoinPathsToMany(false)
                .withImplicitJoinPathsManyToMany(false))
            // Fuera de com.serbaros.traveler: no es un módulo. ArchUnit vigila quién la usa.
            .withTarget(new Target()
                .withPackageName("com.serbaros.travelerdb")
                .withDirectory(output.toString())));
  }

  private static String fingerprint(Path migrations, Path... files) throws Exception {
    MessageDigest digest = MessageDigest.getInstance("SHA-256");
    digest.update(Constants.FULL_VERSION.getBytes());
    try (Stream<Path> scripts = Files.list(migrations)) {
      for (Path file : Stream.concat(scripts.sorted(), List.of(files).stream()).toList()) {
        digest.update(file.getFileName().toString().getBytes());
        digest.update(Files.readAllBytes(file));
      }
    }
    return HexFormat.of().formatHex(digest.digest());
  }
}

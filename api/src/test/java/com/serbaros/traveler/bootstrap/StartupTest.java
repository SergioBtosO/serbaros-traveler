package com.serbaros.traveler.bootstrap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.serbaros.traveler.TravelerApplication;
import java.util.stream.Stream;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;

/** Una configuración incompleta o peligrosa impide arrancar. */
class StartupTest {

  /** Nadie escucha en ese puerto: la API arranca sin conectar con PostgreSQL. */
  private static final String[] DATABASE =
      {"--TRAVELER_DB_URL=jdbc:postgresql://localhost:1/traveler", "--TRAVELER_DB_PASSWORD=x"};
  private static final String[] IDENTITY = {"--TRAVELER_PUBLIC_URL=https://traveler.test",
      "--TRAVELER_OIDC_ISSUER=https://logto.test/oidc", "--TRAVELER_OIDC_CLIENT_ID=x",
      "--TRAVELER_OIDC_CLIENT_SECRET=x"};

  /** Con lo obligatorio, salvo lo que la prueba cambia: Spring une los valores de una opción repetida. */
  private static ConfigurableApplicationContext start(String... arguments) {
    return new SpringApplicationBuilder(TravelerApplication.class)
        .run(Stream.concat(Stream.of(arguments), Stream.concat(Stream.of(DATABASE), Stream.of(IDENTITY))
            .filter(required -> Stream.of(arguments).noneMatch(
                argument -> argument.startsWith(required.substring(0, required.indexOf('=') + 1)))))
            .toArray(String[]::new));
  }

  @ParameterizedTest(name = "{0}")
  @CsvSource(delimiter = '|', value = {
      "sin perfil            | --server.port=0 | --management.server.port=0 | environment",
      "entorno desconocido   | --spring.profiles.active=test | --traveler.environment=otro | environment",
      "prod sin entorno      | --spring.profiles.active=prod | --server.port=0 | environment",
      "app sin HTTPS         | --spring.profiles.active=test | --TRAVELER_PUBLIC_URL=http://traveler.test | publicUrl",
      "app con barra final   | --spring.profiles.active=test | --TRAVELER_PUBLIC_URL=https://traveler.test/ | publicUrl",
      "emisor sin HTTPS      | --spring.profiles.active=test | --TRAVELER_OIDC_ISSUER=http://logto.test/oidc | issuer",
      "emisor con barra final | --spring.profiles.active=test | --TRAVELER_OIDC_ISSUER=https://logto.test/oidc/ | issuer",
      "límite a cero         | --spring.profiles.active=test | --traveler.http.max-body=0 | max-body",
      "límites al revés      | --spring.profiles.active=test | --traveler.http.max-body=6MB | max-body",
      "puerto de gestión igual | --server.port=18080 | --management.server.port=18080 --traveler.environment=test | management.server.port",
      "archivos a medias     | --spring.profiles.active=test | --TRAVELER_S3_ACCESS_KEY=GK0 | almacén",
      "sin puerto de gestión | --spring.profiles.active=test | --management.server.port= | management.server.port",
  })
  void invalidConfigurationFails(String name, String first, String rest, String expected) {
    String[] arguments = (first + " " + rest).split(" ");
    assertThatThrownBy(() -> start(arguments).close())
        .satisfies(failure -> assertThat(messages(failure)).containsIgnoringCase(expected));
  }

  @ParameterizedTest
  @ValueSource(strings = {"TRAVELER_DB_URL", "TRAVELER_DB_PASSWORD", "TRAVELER_PUBLIC_URL",
      "TRAVELER_OIDC_ISSUER", "TRAVELER_OIDC_CLIENT_ID", "TRAVELER_OIDC_CLIENT_SECRET"})
  void settingsAreRequired(String missing) {
    String[] arguments = Stream.of(Stream.of("--spring.profiles.active=prod", "--TRAVELER_ENVIRONMENT=staging"),
            Stream.of(DATABASE), Stream.of(IDENTITY)).flatMap(all -> all)
        .filter(argument -> !argument.startsWith("--" + missing + "=")).toArray(String[]::new);
    assertThatThrownBy(() -> new SpringApplicationBuilder(TravelerApplication.class).run(arguments).close())
        .satisfies(failure -> assertThat(messages(failure)).contains(missing));
  }

  @Test
  void apiNeverMigrates() {
    try (var context = start("--spring.profiles.active=test")) {
      assertThat(context.getBeanNamesForType(Flyway.class)).isEmpty();
    }
  }

  @Test
  void prodStartsWithItsEnvironment() {
    try (var context = start("--spring.profiles.active=prod", "--TRAVELER_ENVIRONMENT=staging",
        "--server.port=0", "--management.server.port=0")) {
      assertThat(context.getBean(TravelerProperties.class).environment())
          .isEqualTo(TravelerProperties.Environment.STAGING);
    }
  }

  private static String messages(Throwable failure) {
    StringBuilder text = new StringBuilder();
    for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
      text.append(cause).append('\n');
    }
    return text.toString();
  }
}

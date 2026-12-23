package com.serbaros.traveler.bootstrap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.serbaros.traveler.TravelerApplication;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;

/** Una configuración incompleta o peligrosa impide arrancar. */
class StartupTest {

  private static ConfigurableApplicationContext start(String... arguments) {
    return new SpringApplicationBuilder(TravelerApplication.class).run(arguments);
  }

  @ParameterizedTest(name = "{0}")
  @CsvSource(delimiter = '|', value = {
      "sin perfil            | --server.port=0 | --management.server.port=0 | environment",
      "entorno desconocido   | --spring.profiles.active=test | --traveler.environment=otro | environment",
      "prod sin entorno      | --spring.profiles.active=prod | --server.port=0 | environment",
      "límite a cero         | --spring.profiles.active=test | --traveler.http.max-body=0 | max-body",
      "límites al revés      | --spring.profiles.active=test | --traveler.http.max-body=6MB | max-body",
      "puerto de gestión igual | --server.port=18080 | --management.server.port=18080 --traveler.environment=test | management.server.port",
      "sin puerto de gestión | --spring.profiles.active=test | --management.server.port= | management.server.port",
  })
  void invalidConfigurationFails(String name, String first, String rest, String expected) {
    String[] arguments = (first + " " + rest).split(" ");
    assertThatThrownBy(() -> start(arguments).close())
        .satisfies(failure -> assertThat(messages(failure)).containsIgnoringCase(expected));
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

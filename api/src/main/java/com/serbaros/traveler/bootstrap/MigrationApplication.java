package com.serbaros.traveler.bootstrap;

import org.springframework.boot.WebApplicationType;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.flyway.autoconfigure.FlywayAutoConfiguration;

/**
 * Aplica las migraciones y termina: {@code java -jar traveler-api.jar migrate}. Es un paso previo al
 * despliegue, con la misma imagen y el usuario {@code traveler_migrator} (06, §6). Si falla, el
 * proceso acaba con error y no se debe arrancar la versión nueva.
 *
 * <p>Sin {@code @Configuration} a propósito: la API no debe encontrarla al escanear.
 */
@ImportAutoConfiguration(FlywayAutoConfiguration.class)
public class MigrationApplication {

  public static final String COMMAND = "migrate";

  public static void run(String... arguments) {
    new SpringApplicationBuilder(MigrationApplication.class)
        .web(WebApplicationType.NONE)
        .properties("spring.config.name=application,migration")
        .run(arguments)
        .close();
  }
}

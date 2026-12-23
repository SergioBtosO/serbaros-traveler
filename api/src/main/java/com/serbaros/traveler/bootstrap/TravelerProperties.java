package com.serbaros.traveler.bootstrap;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.util.unit.DataSize;
import org.springframework.validation.annotation.Validated;

/** Configuración propia. Si falta algo o no es válido, la API no arranca. */
@Validated
@ConfigurationProperties("traveler")
public record TravelerProperties(@NotNull Environment environment, @NotNull @Valid Http http,
    @NotNull @Pattern(regexp = ORIGIN) String publicUrl, @NotNull @Valid Oidc oidc,
    @NotNull @Valid Limit loginLimit, @NotNull @Valid Limit invitationLimit,
    @NotNull @Valid Limit accountLimit, @NotNull @Valid Limit addressLimit) {

  /** Sin barra final: es también el valor exacto de {@code Origin}. Sin HTTPS, solo en el propio equipo. */
  private static final String ORIGIN =
      "https://[a-z0-9.-]+(:[0-9]+)?|http://(localhost|127\\.0\\.0\\.1)(:[0-9]+)?";


  /** El perfil {@code prod} sirve a los tres entornos desplegados; aquí se distingue cuál es. */
  public enum Environment { LOCAL, TEST, DEVELOPMENT, STAGING, PRODUCTION }

  /** Aplicación web de Logto (07, §7). El emisor va sin barra final: es el {@code iss} de los tokens. */
  public record Oidc(@NotNull @Pattern(regexp = "(" + ORIGIN + ")/[a-z/]*[a-z]") String issuer,
      @NotBlank String clientId, @NotBlank String clientSecret) {}

  /**
   * Peticiones por ventana (09, §6). Las dos primeras son de unas rutas: el acceso, por IP; las invitaciones,
   * por IP y por cuenta. Las otras dos cuentan todas las peticiones de una cuenta y de una IP.
   */
  public record Limit(@Positive int requests, @NotNull Duration window) {}

  /** Los valores son los del contrato ({@code 09}, §6). */
  public record Http(@NotNull DataSize maxBody, @NotNull DataSize maxImportBody) {

    @AssertTrue(message = "0 < max-body <= max-import-body")
    public boolean isLimitsValid() {
      return maxBody == null || maxImportBody == null
          || maxBody.toBytes() > 0 && maxBody.compareTo(maxImportBody) <= 0;
    }
  }
}

package com.serbaros.traveler.bootstrap;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import java.time.Duration;
import java.util.stream.Stream;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.util.unit.DataSize;
import org.springframework.validation.annotation.Validated;

/** Configuración propia. Si falta algo o no es válido, la API no arranca. */
@Validated
@ConfigurationProperties("traveler")
public record TravelerProperties(@NotNull Environment environment, @NotNull @Valid Http http,
    @NotNull @Pattern(regexp = ORIGIN) String publicUrl, @NotNull @Valid Oidc oidc,
    @NotNull @Valid Limit loginLimit, @NotNull @Valid Limit invitationLimit,
    @NotNull @Valid Limit accountLimit, @NotNull @Valid Limit addressLimit, @NotNull @Valid Limit uploadLimit,
    @NotNull @Valid Limit importLimit, @NotNull @Valid Files files, @NotNull @Valid Alerts alerts) {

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

  /**
   * El almacén de archivos (Garage). Sin ninguno de los cuatro datos, la API arranca y los archivos responden
   * {@code STORAGE_UNAVAILABLE}; con solo algunos, no arranca.
   *
   * @param endpoint por donde llega la API; {@code publicUrl}, por donde llega el navegador. Sin barra final
   * @param cleanup cuándo se borra lo que nadie usa, o {@code -} para no hacerlo
   */
  public record Files(@Pattern(regexp = "|https?://[a-z0-9.-]+(:[0-9]+)?") String endpoint,
      @Pattern(regexp = "|" + ORIGIN) String publicUrl, @NotBlank String region, @NotBlank String bucket,
      String accessKey, String secretKey, @NotNull DataSize accountSpace, @NotBlank String cleanup) {

    public boolean isConfigured() {
      return !hasNone();
    }

    @AssertTrue(message = "faltan datos del almacén de archivos")
    public boolean isComplete() {
      return hasNone() || Stream.of(endpoint, publicUrl, accessKey, secretKey).noneMatch(Files::isMissing);
    }

    private boolean hasNone() {
      return Stream.of(endpoint, publicUrl, accessKey, secretKey).allMatch(Files::isMissing);
    }

    private static boolean isMissing(String value) {
      return value == null || value.isBlank();
    }
  }

  /**
   * Cuándo avisar (06, §7).
   *
   * @param every cada cuánto se mira; los límites son por ese tiempo
   * @param errors respuestas {@code 5xx} de toda la API
   * @param refusals respuestas {@code 403} o {@code 404} a una misma cuenta
   * @param pingUrl la dirección del vigilante externo, sin barra final, o vacía
   */
  public record Alerts(@NotNull Duration every, @Positive int errors, @Positive int refusals,
      @NotNull @Pattern(regexp = "|(" + ORIGIN + ")/[A-Za-z0-9/_-]*[A-Za-z0-9]") String pingUrl) {}

  /** Los valores son los del contrato ({@code 09}, §6). */
  public record Http(@NotNull DataSize maxBody, @NotNull DataSize maxImportBody) {

    @AssertTrue(message = "0 < max-body <= max-import-body")
    public boolean isLimitsValid() {
      return maxBody == null || maxImportBody == null
          || maxBody.toBytes() > 0 && maxBody.compareTo(maxImportBody) <= 0;
    }
  }
}

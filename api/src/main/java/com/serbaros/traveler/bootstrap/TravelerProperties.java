package com.serbaros.traveler.bootstrap;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.util.unit.DataSize;
import org.springframework.validation.annotation.Validated;

/** Configuración propia. Si falta algo o no es válido, la API no arranca. */
@Validated
@ConfigurationProperties("traveler")
public record TravelerProperties(@NotNull Environment environment, @NotNull @Valid Http http) {

  /** El perfil {@code prod} sirve a los tres entornos desplegados; aquí se distingue cuál es. */
  public enum Environment { LOCAL, TEST, DEVELOPMENT, STAGING, PRODUCTION }

  /** Los valores son los del contrato ({@code 09}, §6). */
  public record Http(@NotNull DataSize maxBody, @NotNull DataSize maxImportBody) {

    @AssertTrue(message = "0 < max-body <= max-import-body")
    public boolean isLimitsValid() {
      return maxBody == null || maxImportBody == null
          || maxBody.toBytes() > 0 && maxBody.compareTo(maxImportBody) <= 0;
    }
  }
}

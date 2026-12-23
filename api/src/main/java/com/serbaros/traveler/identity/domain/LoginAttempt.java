package com.serbaros.traveler.identity.domain;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * Intento de acceso: une la salida hacia el proveedor con la vuelta (07, §2). Se usa una vez.
 *
 * @param reauthSessionId la sesión que se identifica otra vez; {@code null} en un acceso normal
 */
public record LoginAttempt(UUID reauthSessionId, Instant createdAt, Instant expiresAt, String nonce,
    String codeVerifier, String returnTo) {

  public static final Duration LIFETIME = Duration.ofMinutes(10);
  private static final Duration CLOCK_MARGIN = Duration.ofMinutes(1);

  public boolean isReauthentication() {
    return reauthSessionId != null;
  }

  public boolean isExpired(Instant now) {
    return !now.isBefore(expiresAt);
  }

  /** Sin {@code auth_time} no hay prueba de que la persona se haya identificado ahora (07, §9). */
  public boolean provesReauthentication(Instant authTime) {
    return authTime != null && !authTime.isBefore(createdAt.minus(CLOCK_MARGIN));
  }
}

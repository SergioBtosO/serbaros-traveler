package com.serbaros.traveler.identity.domain;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/** Sesión propia de Traveler en un dispositivo (07, §3). */
public record AuthSession(UUID id, UUID userId, Instant lastSeenAt, Instant idleExpiresAt, Instant expiresAt,
    Instant revokedAt, Instant reauthenticatedAt) {

  public static final Duration MAX_IDLE = Duration.ofDays(30);
  public static final Duration MAX_AGE = Duration.ofDays(90);
  private static final Duration TOUCH_EVERY = Duration.ofHours(1);
  private static final Duration REAUTHENTICATION = Duration.ofMinutes(10);

  public enum Status { ACTIVE, EXPIRED, REVOKED }

  /** Revocada gana a caducada: el cliente borra su copia offline en vez de solo bloquearla. */
  public Status status(Instant now) {
    if (revokedAt != null) {
      return Status.REVOKED;
    }
    return now.isBefore(idleExpiresAt) && now.isBefore(expiresAt) ? Status.ACTIVE : Status.EXPIRED;
  }

  /** El último uso se guarda como mucho una vez por hora. */
  public boolean needsTouch(Instant now) {
    return !now.isBefore(lastSeenAt.plus(TOUCH_EVERY));
  }

  public Instant nextIdleExpiry(Instant now) {
    Instant idle = now.plus(MAX_IDLE);
    return idle.isBefore(expiresAt) ? idle : expiresAt;
  }

  /** Hasta cuándo vale haberse identificado otra vez; {@code null} si no lo hizo o ya pasó. */
  public static Instant reauthenticatedUntil(Instant reauthenticatedAt, Instant now) {
    if (reauthenticatedAt == null) {
      return null;
    }
    Instant until = reauthenticatedAt.plus(REAUTHENTICATION);
    return now.isBefore(until) ? until : null;
  }
}

package com.serbaros.traveler.access.domain;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * Invitación de un solo uso. El token no está aquí: solo existe en el enlace, y su hash, en la base de datos.
 *
 * @param role {@code EDITOR} o {@code VIEWER}: un co-{@code owner} se nombra después
 * @param memberId integrante propuesto, o {@code null}
 * @param createdBy {@code null} si esa cuenta se borró
 */
public record Invitation(UUID tripId, UUID id, int version, Role role, UUID memberId, State state,
    UUID createdBy, Instant createdAt, Instant expiresAt) {

  public static final Duration LIFETIME = Duration.ofDays(7);

  /** Lo que se guarda. Que ha caducado se deduce de la fecha. */
  public enum State { PENDING, ACCEPTED, REVOKED }

  public static Invitation create(UUID tripId, UUID id, Role role, UUID memberId, UUID createdBy, Instant now) {
    return new Invitation(tripId, id, 1, role, memberId, State.PENDING, createdBy, now, now.plus(LIFETIME));
  }

  public boolean isExpired(Instant now) {
    return state == State.PENDING && !now.isBefore(expiresAt);
  }

  public boolean isUsable(Instant now) {
    return state == State.PENDING && now.isBefore(expiresAt);
  }
}

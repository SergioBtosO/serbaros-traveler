package com.serbaros.traveler.tripimport.application.port;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/** Quién tiene acceso al viaje. */
public interface TripMembers {

  /** @param memberId su ficha vinculada, o {@code null} */
  record Membership(boolean owner, UUID memberId) {}

  Optional<Membership> find(UUID tripId, UUID userId);

  /** @param memberId su ficha, o {@code null} */
  void own(UUID tripId, UUID userId, UUID memberId, Instant now);
}

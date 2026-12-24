package com.serbaros.traveler.tripimport.application.port;

import java.time.Instant;
import java.util.UUID;

/** Quién tiene acceso al viaje. */
public interface TripMembers {

  boolean isMember(UUID tripId, UUID userId);

  void own(UUID tripId, UUID userId, Instant now);
}

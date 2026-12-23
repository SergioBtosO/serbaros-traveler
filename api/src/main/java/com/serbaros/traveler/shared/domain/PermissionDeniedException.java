package com.serbaros.traveler.shared.domain;

import java.util.UUID;

/** Es miembro del viaje, pero su rol no llega. Lleva lo que necesita la auditoría (06, §8). */
public final class PermissionDeniedException extends ProblemException {

  private final UUID userId;
  private final UUID tripId;
  private final Capability capability;

  public PermissionDeniedException(UUID userId, UUID tripId, Capability capability) {
    super(ProblemCode.PERMISSION_DENIED);
    this.userId = userId;
    this.tripId = tripId;
    this.capability = capability;
  }

  public UUID userId() {
    return userId;
  }

  public UUID tripId() {
    return tripId;
  }

  public Capability capability() {
    return capability;
  }
}

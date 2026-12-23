package com.serbaros.traveler.access.application.port;

import java.util.UUID;

/** Lo que {@code access} deja en la auditoría (06, §8). Se escribe en la misma transacción. */
public interface AccessEvents {

  enum Event {
    INVITATION_CREATED, INVITATION_ACCEPTED, INVITATION_REVOKED, ROLE_CHANGED, MEMBER_LINK_PROPOSED,
    MEMBER_LINK_CONFIRMED, MEMBER_LINK_REJECTED, MEMBER_LINKED, MEMBER_UNLINKED, MEMBERSHIP_REMOVED,
    MEMBERSHIP_LEFT
  }

  /** @param target la cuenta afectada o la invitación */
  void record(Event event, UUID actor, UUID tripId, UUID target);
}

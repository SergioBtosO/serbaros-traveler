package com.serbaros.traveler.access.infrastructure;

import com.serbaros.traveler.access.application.TripAccounts;
import com.serbaros.traveler.access.application.port.AccessEvents.Event;
import com.serbaros.traveler.access.application.port.AccessEvents;
import com.serbaros.traveler.access.application.port.InvitationStore;
import com.serbaros.traveler.access.application.port.MembershipStore;
import com.serbaros.traveler.access.domain.Membership;
import com.serbaros.traveler.access.domain.Role;
import com.serbaros.traveler.shared.application.port.RemovalLog;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public class StoredTripAccounts implements TripAccounts {

  private final MembershipStore memberships;
  private final InvitationStore invitations;
  private final AccessEvents events;
  private final RemovalLog removals;

  public StoredTripAccounts(MembershipStore memberships, InvitationStore invitations, AccessEvents events,
      RemovalLog removals) {
    this.memberships = memberships;
    this.invitations = invitations;
    this.events = events;
    this.removals = removals;
  }

  @Override
  public Optional<Access> find(UUID tripId, UUID userId) {
    return memberships.find(tripId, userId).map(StoredTripAccounts::access);
  }

  @Override
  public List<Access> of(UUID userId) {
    return memberships.listOf(userId).stream().map(StoredTripAccounts::access).toList();
  }

  @Override
  public void own(UUID tripId, UUID userId, UUID memberId, Instant now) {
    memberships.add(new Membership(tripId, userId, 1, Role.OWNER, memberId, null, now));
  }

  @Override
  public void forgetMember(UUID tripId, UUID memberId, UUID changedBy, Instant now) {
    memberships.clearLink(tripId, memberId, changedBy, now).ifPresent(userId -> {
      removals.memberUnlinked(tripId, userId, memberId, now);
      events.record(Event.MEMBER_UNLINKED, changedBy, tripId, userId);
    });
    memberships.clearProposals(tripId, memberId, changedBy, now);
    invitations.clearMember(tripId, memberId, changedBy, now);
  }

  private static Access access(Membership membership) {
    return new Access(membership.tripId(), membership.role().code(), membership.memberId());
  }
}

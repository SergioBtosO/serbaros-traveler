package com.serbaros.traveler.access.application;

import com.serbaros.traveler.access.application.port.MembershipStore;
import com.serbaros.traveler.access.domain.Membership;
import com.serbaros.traveler.access.domain.Permissions;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.PermissionDeniedException;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.Scope;
import java.util.UUID;

/** Los permisos de un viaje, según la membresía de quien lo pide. */
public final class MembershipAccess implements TripAccess {

  private final MembershipStore memberships;

  public MembershipAccess(MembershipStore memberships) {
    this.memberships = memberships;
  }

  @Override
  public Scope require(CurrentUser user, UUID tripId, Capability capability) {
    Membership mine = memberships.find(tripId, user.userId())
        .orElseThrow(() -> new ProblemException(ProblemCode.TRIP_NOT_FOUND));
    return Permissions.scope(mine.role(), capability)
        .orElseThrow(() -> new PermissionDeniedException(user.userId(), tripId, capability));
  }
}

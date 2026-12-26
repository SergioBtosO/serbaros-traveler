package com.serbaros.traveler.tripimport.infrastructure;

import com.serbaros.traveler.access.application.TripAccounts;
import com.serbaros.traveler.tripimport.application.port.TripMembers;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public class AccessTripMembers implements TripMembers {

  private final TripAccounts accounts;

  public AccessTripMembers(TripAccounts accounts) {
    this.accounts = accounts;
  }

  @Override
  public Optional<Membership> find(UUID tripId, UUID userId) {
    return accounts.find(tripId, userId)
        .map(access -> new Membership(access.role().equals("owner"), access.memberId()));
  }

  @Override
  public void own(UUID tripId, UUID userId, UUID memberId, Instant now) {
    accounts.own(tripId, userId, memberId, now);
  }
}

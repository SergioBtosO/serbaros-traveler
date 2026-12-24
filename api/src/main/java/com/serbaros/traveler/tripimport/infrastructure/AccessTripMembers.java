package com.serbaros.traveler.tripimport.infrastructure;

import com.serbaros.traveler.access.application.TripAccounts;
import com.serbaros.traveler.tripimport.application.port.TripMembers;
import java.time.Instant;
import java.util.UUID;

public class AccessTripMembers implements TripMembers {

  private final TripAccounts accounts;

  public AccessTripMembers(TripAccounts accounts) {
    this.accounts = accounts;
  }

  @Override
  public boolean isMember(UUID tripId, UUID userId) {
    return accounts.find(tripId, userId).isPresent();
  }

  /** Sin ficha: la elige después, con {@code linkMyself}. */
  @Override
  public void own(UUID tripId, UUID userId, Instant now) {
    accounts.own(tripId, userId, null, now);
  }
}

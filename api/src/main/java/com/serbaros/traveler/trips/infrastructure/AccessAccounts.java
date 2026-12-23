package com.serbaros.traveler.trips.infrastructure;

import com.serbaros.traveler.access.application.TripAccounts;
import com.serbaros.traveler.trips.application.port.Accounts;
import com.serbaros.traveler.trips.domain.MyAccess;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

public class AccessAccounts implements Accounts {

  private final TripAccounts accounts;

  public AccessAccounts(TripAccounts accounts) {
    this.accounts = accounts;
  }

  @Override
  public Optional<MyAccess> find(UUID tripId, UUID userId) {
    return accounts.find(tripId, userId).map(AccessAccounts::mine);
  }

  @Override
  public Map<UUID, MyAccess> of(UUID userId) {
    return accounts.of(userId).stream()
        .collect(Collectors.toMap(TripAccounts.Access::tripId, AccessAccounts::mine));
  }

  @Override
  public void own(UUID tripId, UUID userId, UUID memberId, Instant now) {
    accounts.own(tripId, userId, memberId, now);
  }

  @Override
  public void forgetMember(UUID tripId, UUID memberId, UUID changedBy, Instant now) {
    accounts.forgetMember(tripId, memberId, changedBy, now);
  }

  private static MyAccess mine(TripAccounts.Access access) {
    return new MyAccess(access.role(), access.memberId());
  }
}

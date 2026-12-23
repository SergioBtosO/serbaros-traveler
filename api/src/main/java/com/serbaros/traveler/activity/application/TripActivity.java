package com.serbaros.traveler.activity.application;

import com.serbaros.traveler.activity.application.port.ActivityStore;
import com.serbaros.traveler.activity.domain.ActivityEntry;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.Page;
import java.util.UUID;

/** El historial que ve el grupo (RN-10). No es la auditoría de seguridad. */
public final class TripActivity {

  private final ActivityStore activity;
  private final TripAccess access;
  private final TripLock trips;
  private final TransactionRunner transactions;

  public TripActivity(ActivityStore activity, TripAccess access, TripLock trips, TransactionRunner transactions) {
    this.activity = activity;
    this.access = access;
    this.trips = trips;
    this.transactions = transactions;
  }

  public Page<ActivityEntry> list(CurrentUser user, UUID tripId, Page.Position before, int limit) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      return Page.of(activity.list(tripId, before, limit + 1), limit,
          entry -> new Page.Position(entry.at(), entry.id()));
    });
  }

  public void clear(CurrentUser user, UUID tripId) {
    transactions.inTransaction(() -> {
      trips.lock(tripId);
      access.require(user, tripId, Capability.ACTIVITY_CLEAR);
      activity.clear(tripId);
      return null;
    });
  }
}

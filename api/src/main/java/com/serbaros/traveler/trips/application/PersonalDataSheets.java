package com.serbaros.traveler.trips.application;

import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.RemovalLog;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.trips.application.port.Accounts;
import com.serbaros.traveler.trips.application.port.PersonalDataStore;
import com.serbaros.traveler.trips.application.port.TripEvents.Event;
import com.serbaros.traveler.trips.application.port.TripEvents;
import com.serbaros.traveler.trips.application.port.TripStore;
import com.serbaros.traveler.trips.domain.PersonalData;
import com.serbaros.traveler.trips.domain.PersonalDataSheet;
import com.serbaros.traveler.trips.domain.Trip;
import java.time.Instant;
import java.time.InstantSource;
import java.util.Objects;
import java.util.UUID;

/**
 * PII de los integrantes. Cada persona ve y cambia la de su ficha vinculada; un {@code owner}, cualquiera, y
 * queda en la auditoría. Es lo único que la devuelve.
 */
public final class PersonalDataSheets {

  /** @param sheet {@code null} si aún no existe */
  public record View(UUID memberId, PersonalDataSheet sheet) {}

  private final PersonalDataStore sheets;
  private final TripStore trips;
  private final Accounts accounts;
  private final TripAccess access;
  private final TripLock lock;
  private final TripEvents events;
  private final RemovalLog removals;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public PersonalDataSheets(PersonalDataStore sheets, TripStore trips, Accounts accounts, TripAccess access,
      TripLock lock, TripEvents events, RemovalLog removals, TransactionRunner transactions, InstantSource clock) {
    this.sheets = sheets;
    this.trips = trips;
    this.accounts = accounts;
    this.access = access;
    this.lock = lock;
    this.events = events;
    this.removals = removals;
    this.transactions = transactions;
    this.clock = clock;
  }

  public View get(CurrentUser user, UUID tripId, UUID memberId) {
    return transactions.inTransaction(() -> {
      authorize(user, tripId, memberId, Event.PERSONAL_DATA_READ);
      requireMember(tripId, memberId);
      return new View(memberId, sheets.find(tripId, memberId).orElse(null));
    });
  }

  /** @param version {@code null} para crear la ficha */
  public View put(CurrentUser user, UUID tripId, UUID memberId, Integer version, PersonalData data) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      authorize(user, tripId, memberId, Event.PERSONAL_DATA_CHANGED);
      Trip trip = requireMember(tripId, memberId);
      PersonalDataSheet current = load(tripId, memberId, version);
      trip.fieldsConfig().check(data);
      Instant now = clock.instant();
      return new View(memberId, current == null
          ? sheets.add(tripId, memberId, data, user.userId(), now)
          : sheets.save(tripId, memberId, new PersonalDataSheet(current.version(), data), user.userId(), now));
    });
  }

  /** Aunque el viaje exija algún dato: la supresión va antes. Queda vacía y con versión nueva. */
  public View clear(CurrentUser user, UUID tripId, UUID memberId, int version) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      authorize(user, tripId, memberId, Event.PERSONAL_DATA_CLEARED);
      requireMember(tripId, memberId);
      load(tripId, memberId, version);
      Instant now = clock.instant();
      removals.personalDataDeleted(tripId, memberId, now);
      return new View(memberId, sheets.save(tripId, memberId,
          new PersonalDataSheet(version, PersonalData.EMPTY), user.userId(), now));
    });
  }

  /** Antes de decir si el integrante o su ficha existen: a quien no puede verla no se le dice. */
  private void authorize(CurrentUser user, UUID tripId, UUID memberId, Event event) {
    access.require(user, tripId, Capability.PERSONAL_DATA_OWN);
    boolean own = accounts.find(tripId, user.userId()).filter(mine -> memberId.equals(mine.memberId())).isPresent();
    if (!own) {
      access.require(user, tripId, Capability.PERSONAL_DATA_ANY);
      events.record(event, user.userId(), tripId, memberId);
    }
  }

  private Trip requireMember(UUID tripId, UUID memberId) {
    Trip trip = trips.find(tripId).orElseThrow();
    if (trip.member(memberId).isEmpty()) {
      throw new ProblemException(ProblemCode.RESOURCE_NOT_FOUND);
    }
    return trip;
  }

  private PersonalDataSheet load(UUID tripId, UUID memberId, Integer version) {
    PersonalDataSheet found = sheets.find(tripId, memberId).orElse(null);
    Integer current = found == null ? null : found.version();
    if (!Objects.equals(current, version)) {
      throw ProblemException.versionConflict("MemberPersonalData", memberId, current);
    }
    return found;
  }
}

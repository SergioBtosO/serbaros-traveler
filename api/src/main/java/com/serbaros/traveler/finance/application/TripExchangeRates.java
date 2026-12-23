package com.serbaros.traveler.finance.application;

import com.serbaros.traveler.finance.application.port.FinanceEvents;
import com.serbaros.traveler.finance.application.port.FinanceEvents.Event;
import com.serbaros.traveler.finance.application.port.RateStore;
import com.serbaros.traveler.finance.domain.ExchangeRates;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.ActivityLog;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.domain.ActivityNote;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.RateFraction;
import java.time.Instant;
import java.time.InstantSource;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;

/** Las tasas propias de un viaje. Cambiarlas solo afecta a los importes nuevos y a lo previsto ({@code D-48}). */
public final class TripExchangeRates {

  private final RateStore rates;
  private final TripAccess access;
  private final TripLock lock;
  private final ActivityLog activity;
  private final FinanceEvents events;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public TripExchangeRates(RateStore rates, TripAccess access, TripLock lock, ActivityLog activity,
      FinanceEvents events, TransactionRunner transactions, InstantSource clock) {
    this.rates = rates;
    this.access = access;
    this.lock = lock;
    this.activity = activity;
    this.events = events;
    this.transactions = transactions;
    this.clock = clock;
  }

  public ExchangeRates get(CurrentUser user, UUID tripId) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      lock.share(tripId);
      return rates.find(tripId);
    });
  }

  /** @param version {@code null} si aún no tiene */
  public ExchangeRates set(CurrentUser user, UUID tripId, Integer version, Map<Currency, RateFraction> overrides) {
    return change(user, tripId, version, overrides, Event.TRIP_RATES_CHANGED, FinanceNotes::ratesChanged);
  }

  public ExchangeRates reset(CurrentUser user, UUID tripId, int version) {
    return change(user, tripId, version, Map.of(), Event.TRIP_RATES_RESET, saved -> FinanceNotes.ratesReset());
  }

  private ExchangeRates change(CurrentUser user, UUID tripId, Integer version, Map<Currency, RateFraction> overrides,
      Event event, Function<ExchangeRates, ActivityNote> note) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.MONEY_RATES);
      ExchangeRates before = rates.find(tripId);
      Integer current = before.version() == 0 ? null : before.version();
      if (!Objects.equals(current, version)) {
        throw ProblemException.versionConflict("ExchangeRates", tripId, current);
      }
      ExchangeRates after = before.with(overrides);
      if (after.equals(before)) {
        return before;
      }
      Instant now = clock.instant();
      ExchangeRates saved = rates.save(after, user.userId(), now);
      activity.record(tripId, user.userId(), note.apply(saved), now);
      events.record(event, user.userId(), tripId, null);
      return saved;
    });
  }
}

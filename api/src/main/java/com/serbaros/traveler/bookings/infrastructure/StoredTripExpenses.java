package com.serbaros.traveler.bookings.infrastructure;

import com.serbaros.traveler.bookings.application.TripExpenses;
import com.serbaros.traveler.bookings.application.port.BookingStore;
import com.serbaros.traveler.bookings.application.port.BookingTrip;
import com.serbaros.traveler.bookings.domain.BookingDirection;
import com.serbaros.traveler.bookings.domain.BookingItem;
import com.serbaros.traveler.bookings.domain.Payer;
import com.serbaros.traveler.bookings.domain.People;
import java.util.List;
import java.util.UUID;

public class StoredTripExpenses implements TripExpenses {

  private final BookingStore bookings;
  private final BookingTrip trip;

  public StoredTripExpenses(BookingStore bookings, BookingTrip trip) {
    this.bookings = bookings;
    this.trip = trip;
  }

  @Override
  public List<TripExpense> of(UUID tripId) {
    People people = trip.people(tripId);
    return bookings.list(tripId).stream().map(item -> expense(item, people)).toList();
  }

  private static TripExpense expense(BookingItem item, People people) {
    var details = item.details();
    return new TripExpense(item.id(), item.version(), details.category().toString(), details.isActual(),
        details.direction() == BookingDirection.INCOME, details.cost(), item.appliedRate(),
        details.payer().memberId(), details.payer().kind() == Payer.Kind.FUND,
        details.isActual() ? people.actual(details) : List.of(), details.split());
  }
}

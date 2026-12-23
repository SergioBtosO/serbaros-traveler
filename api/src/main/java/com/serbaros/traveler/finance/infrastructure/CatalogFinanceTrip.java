package com.serbaros.traveler.finance.infrastructure;

import com.serbaros.traveler.bookings.application.BookingGates;
import com.serbaros.traveler.bookings.application.TripExpenses;
import com.serbaros.traveler.finance.application.port.FinanceTrip;
import com.serbaros.traveler.finance.domain.Expense;
import com.serbaros.traveler.planning.application.AgendaRoutes;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.RateTable;
import com.serbaros.traveler.trips.application.TripRoster;
import java.util.UUID;
import java.util.stream.Collectors;

public class CatalogFinanceTrip implements FinanceTrip {

  private final TripRoster trips;
  private final BookingGates gates;
  private final TripExpenses expenses;
  private final AgendaRoutes plans;

  public CatalogFinanceTrip(TripRoster trips, BookingGates gates, TripExpenses expenses, AgendaRoutes plans) {
    this.trips = trips;
    this.gates = gates;
    this.expenses = expenses;
    this.plans = plans;
  }

  @Override
  public Money read(UUID tripId, RateTable rates) {
    var roster = trips.of(tripId);
    var items = expenses.of(tripId);
    return new Money(roster.tripVersion(), roster.people().stream().map(TripRoster.Person::id).toList(),
        roster.people().stream().filter(TripRoster.Person::active).map(TripRoster.Person::id)
            .collect(Collectors.toSet()),
        routeApproved(tripId), plans.displayCurrency(tripId),
        items.stream().collect(Collectors.toMap(TripExpenses.TripExpense::id, TripExpenses.TripExpense::version)),
        items.stream().map(item -> new Expense(item.category(), item.actual(), item.income(),
            Expense.eurMinor(item.amount(), item.appliedRate(), item.actual(), rates), item.payerId(),
            item.paidByFund(), item.participants(), item.split())).toList());
  }

  @Override
  public boolean routeApproved(UUID tripId) {
    return gates.current(tripId).routeApproved();
  }
}

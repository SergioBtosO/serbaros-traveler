package com.serbaros.traveler.finance.application;

import com.serbaros.traveler.finance.application.port.FinanceTrip;
import com.serbaros.traveler.finance.application.port.FundStore;
import com.serbaros.traveler.finance.application.port.PaymentStore;
import com.serbaros.traveler.finance.domain.BalanceRevision;
import com.serbaros.traveler.finance.domain.BalanceTotals;
import com.serbaros.traveler.finance.domain.CommonFund;
import com.serbaros.traveler.finance.domain.FundStatement;
import com.serbaros.traveler.finance.domain.Payment;
import com.serbaros.traveler.finance.domain.Settlement;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.application.port.TripRates;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.Currency;
import java.util.List;
import java.util.UUID;

/** El balance de un viaje. Se calcula al pedirlo: no se guarda. */
public final class Balances {

  /** @param revision lo que hay que devolver para pagar una deuda de este balance */
  public record View(String revision, Currency displayCurrency, Settlement settlement, BalanceTotals totals,
      FundStatement fund, boolean fundClosed, boolean routeApproved, boolean canRegisterPayment) {}

  private final FinanceTrip trip;
  private final PaymentStore payments;
  private final FundStore funds;
  private final TripRates rates;
  private final TripAccess access;
  private final TripLock lock;
  private final TransactionRunner transactions;

  public Balances(FinanceTrip trip, PaymentStore payments, FundStore funds, TripRates rates, TripAccess access,
      TripLock lock, TransactionRunner transactions) {
    this.trip = trip;
    this.payments = payments;
    this.funds = funds;
    this.rates = rates;
    this.access = access;
    this.lock = lock;
    this.transactions = transactions;
  }

  private record Data(FinanceTrip.Money money, List<Payment> payments, CommonFund fund) {}

  /** El cálculo va fuera de la transacción: no retiene el viaje ni la conexión. */
  public View get(CurrentUser user, UUID tripId) {
    Data data = transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      lock.share(tripId);
      return new Data(trip.read(tripId, rates.of(tripId)), payments.list(tripId), funds.find(tripId));
    });
    var money = data.money();
    FundStatement statement = FundStatement.of(
        data.fund(), Settlement.fundSpent(money.members(), money.expenses()), money.members());
    return new View(
        BalanceRevision.of(money.tripVersion(), money.expenseVersions(), data.payments(), data.fund().version()),
        money.displayCurrency(),
        Settlement.of(money.members(), money.expenses(), data.payments().stream().map(Payment::flow).toList(),
            statement.imputed()),
        BalanceTotals.of(money.expenses()), statement, data.fund().closed(), money.routeApproved(),
        money.routeApproved() && money.members().size() > 1);
  }
}

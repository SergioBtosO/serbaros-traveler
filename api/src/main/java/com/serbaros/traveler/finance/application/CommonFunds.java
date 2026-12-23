package com.serbaros.traveler.finance.application;

import com.serbaros.traveler.finance.application.port.FinanceEvents;
import com.serbaros.traveler.finance.application.port.FinanceEvents.Event;
import com.serbaros.traveler.finance.application.port.FinanceTrip;
import com.serbaros.traveler.finance.application.port.FundStore;
import com.serbaros.traveler.finance.application.port.PaymentStore;
import com.serbaros.traveler.finance.domain.BalanceRevision;
import com.serbaros.traveler.finance.domain.CommonFund;
import com.serbaros.traveler.finance.domain.Contribution;
import com.serbaros.traveler.finance.domain.FundStatement;
import com.serbaros.traveler.finance.domain.Settlement;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.ActivityLog;
import com.serbaros.traveler.shared.application.port.IdempotencyKeys;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.application.port.TripRates;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.PermissionDeniedException;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.RateTable;
import com.serbaros.traveler.shared.domain.Scope;
import java.time.Instant;
import java.time.InstantSource;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/** El fondo común de un viaje. Una versión {@code null} dice que aún no existe. */
public final class CommonFunds {

  public record View(CommonFund fund, FundStatement statement) {}

  /** @param replayed ya estaba registrado: es el estado actual */
  public record Created(View view, boolean replayed) {}

  public record NewContribution(UUID id, UUID memberId, Money amount, LocalDate date, String method, String notes) {}

  private final FundStore funds;
  private final PaymentStore payments;
  private final FinanceTrip trip;
  private final TripRates rates;
  private final TripAccess access;
  private final TripLock lock;
  private final IdempotencyKeys keys;
  private final ActivityLog activity;
  private final FinanceEvents events;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public CommonFunds(FundStore funds, PaymentStore payments, FinanceTrip trip, TripRates rates, TripAccess access,
      TripLock lock, IdempotencyKeys keys, ActivityLog activity, FinanceEvents events, TransactionRunner transactions,
      InstantSource clock) {
    this.funds = funds;
    this.payments = payments;
    this.trip = trip;
    this.rates = rates;
    this.access = access;
    this.lock = lock;
    this.keys = keys;
    this.activity = activity;
    this.events = events;
    this.transactions = transactions;
    this.clock = clock;
  }

  public View get(CurrentUser user, UUID tripId) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      lock.share(tripId);
      return view(funds.find(tripId));
    });
  }

  public Created contribute(CurrentUser user, UUID tripId, Integer version, UUID key, NewContribution request) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.MONEY_RECORD);
      Instant now = clock.instant();
      boolean repeated = keys.register(new IdempotencyKeys.Request(user.userId(), key, "contribute",
          tripId + " " + version + " " + request, request.id()), now).isPresent();
      CommonFund fund = funds.find(tripId);
      if (repeated) {
        if (fund.contribution(request.id()).isEmpty()) {
          throw new ProblemException(ProblemCode.IDEMPOTENT_RESULT_GONE);
        }
        return new Created(view(fund), true);
      }
      check(fund, version);
      if (fund.contribution(request.id()).isPresent()) {
        throw new ProblemException(ProblemCode.ID_ALREADY_EXISTS);
      }
      RateTable table = rates.of(tripId);
      var money = trip.read(tripId, table);
      requireApproved(money.routeApproved());
      if (!money.members().contains(request.memberId())) {
        throw new ProblemException(ProblemCode.REFERENCE_INVALID);
      }
      if (!money.active().contains(request.memberId())) {
        throw new ProblemException(ProblemCode.FUND_MEMBER_INACTIVE);
      }
      var contribution = Contribution.manual(request.id(), request.memberId(), request.amount(),
          table.toEur(request.amount().currency()), request.date(), request.method(), request.notes(), user.userId());
      CommonFund saved = funds.save(fund.with(List.of(contribution)), user.userId(), now);
      activity.record(tripId, user.userId(), FinanceNotes.contributed(contribution), now);
      events.record(Event.CONTRIBUTION_CREATED, user.userId(), tripId, contribution.id());
      return new Created(view(saved, money), false);
    });
  }

  /** Ya puso la parte del déficit que tenía pendiente. */
  public View confirm(CurrentUser user, UUID tripId, int version, UUID contributionId) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.MONEY_RECORD);
      CommonFund fund = funds.find(tripId);
      Contribution contribution = find(fund, contributionId);
      check(fund, version);
      requireApproved(trip.routeApproved(tripId));
      Instant now = clock.instant();
      CommonFund saved = funds.save(fund.confirm(contributionId), user.userId(), now);
      activity.record(tripId, user.userId(), FinanceNotes.confirmed(contribution), now);
      return view(saved);
    });
  }

  public View deleteContribution(CurrentUser user, UUID tripId, int version, UUID contributionId) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      Scope scope = access.require(user, tripId, Capability.MONEY_DELETE);
      CommonFund fund = funds.find(tripId);
      Contribution contribution = find(fund, contributionId);
      if (scope == Scope.OWN && !user.userId().equals(contribution.recordedBy())) {
        throw new PermissionDeniedException(user.userId(), tripId, Capability.MONEY_DELETE);
      }
      check(fund, version);
      requireApproved(trip.routeApproved(tripId));
      Instant now = clock.instant();
      CommonFund saved = funds.save(fund.without(contributionId), user.userId(), now);
      activity.record(tripId, user.userId(), FinanceNotes.contributionDeleted(contribution), now);
      events.record(Event.CONTRIBUTION_DELETED, user.userId(), tripId, contributionId);
      return view(saved);
    });
  }

  /** Reabrirlo se puede siempre; cerrarlo, solo con la ruta aprobada ({@code D-70}). */
  public View setClosed(CurrentUser user, UUID tripId, Integer version, boolean closed) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.MONEY_SETTLE_FUND);
      CommonFund fund = funds.find(tripId);
      check(fund, version);
      if (closed) {
        requireApproved(trip.routeApproved(tripId));
      }
      if (fund.version() > 0 && fund.closed() == closed) {
        return view(fund);
      }
      Instant now = clock.instant();
      CommonFund saved = funds.save(fund.closed(closed), user.userId(), now);
      if (fund.closed() != closed) {
        activity.record(tripId, user.userId(), FinanceNotes.closed(closed), now);
        events.record(closed ? Event.FUND_CLOSED : Event.FUND_REOPENED, user.userId(), tripId, null);
      }
      return view(saved);
    });
  }

  /** @param advancedBy {@code null}: un aporte pendiente por persona, según lo que puso cada una */
  public Created settleDeficit(CurrentUser user, UUID tripId, Integer version, UUID key, String balanceRevision,
      UUID advancedBy, LocalDate date) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.MONEY_SETTLE_FUND);
      Instant now = clock.instant();
      // Los aportes los crea el servidor: como recurso creado se apunta el viaje.
      boolean repeated = keys.register(new IdempotencyKeys.Request(user.userId(), key, "settleFundDeficit",
          tripId + " " + version + " " + Arrays.asList(balanceRevision, advancedBy, date), tripId), now).isPresent();
      CommonFund fund = funds.find(tripId);
      if (repeated) {
        return new Created(view(fund), true);
      }
      check(fund, version);
      var money = trip.read(tripId, rates.of(tripId));
      if (!balanceRevision.equals(BalanceRevision.of(
          money.tripVersion(), money.expenseVersions(), payments.list(tripId), fund.version()))) {
        throw new ProblemException(ProblemCode.BALANCE_CHANGED);
      }
      requireApproved(money.routeApproved());
      if (advancedBy != null && !money.members().contains(advancedBy)) {
        throw new ProblemException(ProblemCode.REFERENCE_INVALID);
      }
      CommonFund settled = fund.settleDeficit(
          view(fund, money).statement(), advancedBy, date, user.userId(), UUID::randomUUID);
      CommonFund saved = funds.save(settled, user.userId(), now);
      activity.record(tripId, user.userId(), FinanceNotes.deficitSettled(advancedBy), now);
      saved.contributions().stream().skip(fund.contributions().size()).forEach(added ->
          events.record(Event.CONTRIBUTION_CREATED, user.userId(), tripId, added.id()));
      return new Created(view(saved, money), false);
    });
  }

  private static Contribution find(CommonFund fund, UUID id) {
    return fund.contribution(id).orElseThrow(() -> new ProblemException(ProblemCode.RESOURCE_NOT_FOUND));
  }

  private static void check(CommonFund fund, Integer version) {
    Integer current = fund.version() == 0 ? null : fund.version();
    if (!Objects.equals(current, version)) {
      throw ProblemException.versionConflict("CommonFund", fund.tripId(), current);
    }
  }

  private static void requireApproved(boolean routeApproved) {
    if (!routeApproved) {
      throw new ProblemException(ProblemCode.ROUTE_NOT_APPROVED);
    }
  }

  private View view(CommonFund fund) {
    return view(fund, trip.read(fund.tripId(), rates.of(fund.tripId())));
  }

  private static View view(CommonFund fund, FinanceTrip.Money money) {
    return new View(fund,
        FundStatement.of(fund, Settlement.fundSpent(money.members(), money.expenses()), money.members()));
  }
}

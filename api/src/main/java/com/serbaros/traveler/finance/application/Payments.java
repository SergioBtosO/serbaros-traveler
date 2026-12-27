package com.serbaros.traveler.finance.application;

import com.serbaros.traveler.finance.application.port.FinanceEvents;
import com.serbaros.traveler.finance.application.port.FinanceEvents.Event;
import com.serbaros.traveler.finance.application.port.FinanceTrip;
import com.serbaros.traveler.finance.application.port.FundStore;
import com.serbaros.traveler.finance.application.port.PaymentStore;
import com.serbaros.traveler.finance.domain.BalanceRevision;
import com.serbaros.traveler.finance.domain.Payment;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.ActivityLog;
import com.serbaros.traveler.shared.application.port.Attachments;
import com.serbaros.traveler.shared.application.port.IdempotencyKeys;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.application.port.TripRates;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.FilePurpose;
import com.serbaros.traveler.shared.domain.FileRef;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.Page;
import com.serbaros.traveler.shared.domain.PermissionDeniedException;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.RateTable;
import com.serbaros.traveler.shared.domain.Scope;
import java.time.Instant;
import java.time.InstantSource;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/** Los pagos entre integrantes. */
public final class Payments {

  /** Lo que se escribe al registrar uno. Sin {@code receiptFileId}, el nombre no se guarda. */
  public record NewPayment(UUID id, UUID from, UUID to, Money amount, Payment.Type type, LocalDate date,
      Payment.Method method, String notes, UUID receiptFileId, String receiptName) {}

  /** @param receipt {@code null} si no tiene */
  public record View(Payment payment, FileRef receipt) {}

  /** @param replayed ya estaba registrado */
  public record Created(View view, boolean replayed) {}

  private final PaymentStore payments;
  private final FundStore funds;
  private final FinanceTrip trip;
  private final Attachments attachments;
  private final TripRates rates;
  private final TripAccess access;
  private final TripLock lock;
  private final IdempotencyKeys keys;
  private final ActivityLog activity;
  private final FinanceEvents events;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public Payments(PaymentStore payments, FundStore funds, FinanceTrip trip, Attachments attachments, TripRates rates,
      TripAccess access, TripLock lock, IdempotencyKeys keys, ActivityLog activity, FinanceEvents events,
      TransactionRunner transactions, InstantSource clock) {
    this.payments = payments;
    this.funds = funds;
    this.trip = trip;
    this.attachments = attachments;
    this.rates = rates;
    this.access = access;
    this.lock = lock;
    this.keys = keys;
    this.activity = activity;
    this.events = events;
    this.transactions = transactions;
    this.clock = clock;
  }

  public Page<View> list(CurrentUser user, UUID tripId, Page.Position before, int limit) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      lock.share(tripId);
      var page = Page.of(payments.list(tripId, before, limit + 1), limit,
          payment -> new Page.Position(payment.createdAt(), payment.id()));
      var receipts = attachments.find(tripId, page.items().stream().map(Payment::receiptFileId)
          .filter(Objects::nonNull).collect(Collectors.toSet()));
      return page.with(page.items().stream()
          .map(payment -> new View(payment, receipts.get(payment.receiptFileId()))).toList());
    });
  }

  public View get(CurrentUser user, UUID tripId, UUID id) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      lock.share(tripId);
      return view(tripId, find(tripId, id));
    });
  }

  /**
   * @param balanceRevision la del balance que vio quien paga: si el dinero se ha movido, {@code BALANCE_CHANGED},
   *     para que dos personas no paguen la misma deuda
   */
  public Created register(CurrentUser user, UUID tripId, UUID key, String balanceRevision, NewPayment request) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.MONEY_RECORD);
      Instant now = clock.instant();
      var repeated = keys.register(new IdempotencyKeys.Request(user.userId(), key, "registerPayment",
          tripId + " " + balanceRevision + " " + request, request.id()), now);
      if (repeated.isPresent()) {
        return new Created(view(tripId, payments.find(tripId, request.id())
            .orElseThrow(() -> new ProblemException(ProblemCode.IDEMPOTENT_RESULT_GONE))), true);
      }
      if (payments.find(tripId, request.id()).isPresent()) {
        throw new ProblemException(ProblemCode.ID_ALREADY_EXISTS);
      }
      RateTable table = rates.of(tripId);
      var money = trip.read(tripId, table);
      List<Payment> existing = payments.list(tripId);
      if (!balanceRevision.equals(BalanceRevision.of(
          money.tripVersion(), money.expenseVersions(), existing, funds.find(tripId).version()))) {
        throw new ProblemException(ProblemCode.BALANCE_CHANGED);
      }
      if (!money.routeApproved()) {
        throw new ProblemException(ProblemCode.ROUTE_NOT_APPROVED);
      }
      check(request, money.members(), existing.size());
      UUID receipt = request.receiptFileId();
      if (receipt != null) {
        attachments.link(tripId, receipt, FilePurpose.PAYMENT_RECEIPT);
      }
      Payment saved = payments.add(tripId, new Payment(request.id(), 0, request.from(), request.to(),
          request.amount(), request.type(), request.date(), request.method(), request.notes(),
          table.toEur(request.amount().currency()), receipt, receipt == null ? "" : request.receiptName().strip(),
          user.userId(), now));
      activity.record(tripId, user.userId(), FinanceNotes.paid(saved), now);
      events.record(Event.PAYMENT_CREATED, user.userId(), tripId, saved.id());
      return new Created(view(tripId, saved), false);
    });
  }

  /** Puede pagar o cobrar alguien de baja, para liquidar lo suyo ({@code D-16}). */
  private static void check(NewPayment request, List<UUID> members, int existing) {
    if (members.size() < 2) {
      throw new ProblemException(ProblemCode.PAYMENT_NEEDS_TWO_MEMBERS);
    }
    if (request.from().equals(request.to())) {
      throw new ProblemException(ProblemCode.PAYMENT_SAME_MEMBER);
    }
    if (!members.containsAll(List.of(request.from(), request.to()))) {
      throw new ProblemException(ProblemCode.REFERENCE_INVALID);
    }
    if (existing >= Payment.MAX_PER_TRIP) {
      throw new ProblemException(ProblemCode.COLLECTION_LIMIT_REACHED);
    }
  }

  public void delete(CurrentUser user, UUID tripId, UUID id, int version) {
    transactions.inTransaction(() -> {
      lock.lock(tripId);
      Scope scope = access.require(user, tripId, Capability.MONEY_DELETE);
      Payment payment = find(tripId, id);
      if (scope == Scope.OWN && !user.userId().equals(payment.recordedBy())) {
        throw new PermissionDeniedException(user.userId(), tripId, Capability.MONEY_DELETE);
      }
      if (payment.version() != version) {
        throw ProblemException.versionConflict("Payment", id, payment.version());
      }
      if (!trip.routeApproved(tripId)) {
        throw new ProblemException(ProblemCode.ROUTE_NOT_APPROVED);
      }
      Instant now = clock.instant();
      payments.delete(tripId, id);
      if (payment.receiptFileId() != null) {
        attachments.discard(tripId, payment.receiptFileId(), now);
      }
      activity.record(tripId, user.userId(), FinanceNotes.unpaid(payment), now);
      events.record(Event.PAYMENT_DELETED, user.userId(), tripId, id);
      return null;
    });
  }

  private Payment find(UUID tripId, UUID id) {
    return payments.find(tripId, id).orElseThrow(() -> new ProblemException(ProblemCode.RESOURCE_NOT_FOUND));
  }

  private View view(UUID tripId, Payment payment) {
    UUID receipt = payment.receiptFileId();
    return new View(payment, receipt == null ? null : attachments.find(tripId, Set.of(receipt)).get(receipt));
  }
}

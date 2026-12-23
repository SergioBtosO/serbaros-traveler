package com.serbaros.traveler.bookings.application;

import com.serbaros.traveler.bookings.application.port.BookingEvents;
import com.serbaros.traveler.bookings.application.port.BookingStore;
import com.serbaros.traveler.bookings.application.port.BookingTrip;
import com.serbaros.traveler.bookings.application.port.GateStore;
import com.serbaros.traveler.bookings.domain.BookingGate;
import com.serbaros.traveler.bookings.domain.BookingItem;
import com.serbaros.traveler.bookings.domain.RouteSync;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.ActivityLog;
import com.serbaros.traveler.shared.application.port.IdempotencyKeys;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.domain.ActivityNote;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.time.Instant;
import java.time.InstantSource;
import java.util.List;
import java.util.UUID;
import java.util.function.UnaryOperator;

/** La puerta de aprobación, su lista de tareas y las partidas que salen de la ruta. */
public final class BookingApproval {

  public record Summary(int added, int recalculated, int removed) {}

  public record Approved(BookingGate gate, Summary sync) {}

  /** @param replayed la tarea ya estaba: es el estado actual */
  public record Created(BookingGate gate, boolean replayed) {}

  private static final Summary NOTHING = new Summary(0, 0, 0);

  private final GateStore gates;
  private final BookingStore bookings;
  private final BookingTrip trip;
  private final TripAccess access;
  private final TripLock lock;
  private final IdempotencyKeys keys;
  private final ActivityLog activity;
  private final BookingEvents events;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public BookingApproval(GateStore gates, BookingStore bookings, BookingTrip trip, TripAccess access, TripLock lock,
      IdempotencyKeys keys, ActivityLog activity, BookingEvents events, TransactionRunner transactions,
      InstantSource clock) {
    this.gates = gates;
    this.bookings = bookings;
    this.trip = trip;
    this.access = access;
    this.lock = lock;
    this.keys = keys;
    this.activity = activity;
    this.events = events;
    this.transactions = transactions;
    this.clock = clock;
  }

  public BookingGate get(CurrentUser user, UUID tripId) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      lock.share(tripId);
      return gates.find(tripId);
    });
  }

  public BookingGate set(CurrentUser user, UUID tripId, int version, BookingGate.Check check, boolean value) {
    return transactions.inTransaction(() -> {
      BookingGate gate = openGate(user, tripId, version);
      return save(user, gate, gate.with(check, value));
    });
  }

  /** La primera vez, si no hay partidas, las saca de la ruta de agenda (RN-38, RN-39). */
  public Approved approve(CurrentUser user, UUID tripId, int version) {
    return transactions.inTransaction(() -> {
      BookingGate before = openGate(user, tripId, version);
      if (!trip.hasDates(tripId)) {
        throw new ProblemException(ProblemCode.BOOKING_DATES_REQUIRED);
      }
      BookingGate after = save(user, before, before.approve());
      Instant now = clock.instant();
      Summary sync = bookings.count(tripId) > 0 ? NOTHING
          : summary(apply(user, tripId, true, now, trip.agendaRoute(tripId)));
      if (after.version() != before.version()) {
        events.gateApproved(user.userId(), tripId);
      }
      if (after.version() != before.version() || sync.added() > 0) {
        activity.record(tripId, user.userId(), BookingNotes.approved(), now);
      }
      return new Approved(after, sync);
    });
  }

  public BookingGate reopen(CurrentUser user, UUID tripId, int version) {
    return transactions.inTransaction(() -> {
      BookingGate before = openGate(user, tripId, version);
      BookingGate after = save(user, before, before.reopen());
      if (after.version() != before.version()) {
        events.gateReopened(user.userId(), tripId);
      }
      return after;
    });
  }

  public Created addTask(CurrentUser user, UUID tripId, int version, UUID key, String taskId, String text) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.BOOKINGS_CHECKLIST);
      // El id de una tarea no es un UUID: como recurso creado se apunta el viaje.
      var repeated = keys.register(new IdempotencyKeys.Request(user.userId(), key, "addChecklistTask",
          tripId + " " + version + " " + List.of(taskId, text), tripId), clock.instant());
      BookingGate gate = gates.find(tripId);
      if (repeated.isPresent()) {
        if (!gate.hasTask(taskId)) {
          throw new ProblemException(ProblemCode.IDEMPOTENT_RESULT_GONE);
        }
        return new Created(gate, true);
      }
      check(gate, version);
      if (gate.hasTask(taskId)) {
        throw new ProblemException(ProblemCode.ID_ALREADY_EXISTS);
      }
      return new Created(save(user, gate, gate.addTask(taskId, text)), false);
    });
  }

  public BookingGate setTaskDone(CurrentUser user, UUID tripId, int version, String taskId, boolean done) {
    return changeTasks(user, tripId, version, gate -> gate.setDone(taskId, done));
  }

  public BookingGate removeTask(CurrentUser user, UUID tripId, int version, String taskId) {
    return changeTasks(user, tripId, version, gate -> gate.removeTask(taskId));
  }

  /** @param addMissing {@code false}: solo pone al día y retira */
  public Summary sync(CurrentUser user, UUID tripId, boolean addMissing) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.BOOKINGS_EDIT);
      RouteSync.Route route = trip.agendaRoute(tripId);
      if (addMissing && route.stops().isEmpty()) {
        throw new ProblemException(ProblemCode.BOOKING_NO_ROUTE);
      }
      Instant now = clock.instant();
      RouteSync sync = apply(user, tripId, addMissing, now, route);
      BookingNotes.synced(sync).ifPresent(note -> activity.record(tripId, user.userId(), note, now));
      return summary(sync);
    });
  }

  private RouteSync apply(CurrentUser user, UUID tripId, boolean addMissing, Instant now, RouteSync.Route route) {
    List<BookingItem> existing = bookings.list(tripId);
    RouteSync sync = RouteSync.of(route, trip.people(tripId), existing, addMissing, UUID::randomUUID, now);
    if (existing.size() - sync.removed().size() + sync.added().size() > BookingItem.MAX_PER_TRIP) {
      throw new ProblemException(ProblemCode.COLLECTION_LIMIT_REACHED);
    }
    sync.removed().forEach(item -> bookings.delete(tripId, item.id()));
    sync.recalculated().forEach(item -> bookings.save(tripId, item, user.userId(), now));
    sync.added().forEach(item -> bookings.add(tripId, item, user.userId()));
    return sync;
  }

  private static Summary summary(RouteSync sync) {
    return new Summary(sync.added().size(), sync.recalculated().size(), sync.removed().size());
  }

  private BookingGate changeTasks(CurrentUser user, UUID tripId, int version, UnaryOperator<BookingGate> work) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.BOOKINGS_CHECKLIST);
      BookingGate gate = gates.find(tripId);
      check(gate, version);
      return save(user, gate, work.apply(gate));
    });
  }

  private BookingGate openGate(CurrentUser user, UUID tripId, int version) {
    lock.lock(tripId);
    access.require(user, tripId, Capability.BOOKINGS_GATE);
    BookingGate gate = gates.find(tripId);
    check(gate, version);
    return gate;
  }

  private static void check(BookingGate gate, int version) {
    if (gate.version() != version) {
      throw ProblemException.versionConflict("BookingGate", gate.tripId(), gate.version());
    }
  }

  /** Si no cambia nada, no sube la versión. */
  private BookingGate save(CurrentUser user, BookingGate before, BookingGate after) {
    return after.equals(before) ? before : gates.save(before, after, user.userId(), clock.instant());
  }
}

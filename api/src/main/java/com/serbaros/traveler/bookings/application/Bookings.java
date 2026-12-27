package com.serbaros.traveler.bookings.application;

import com.serbaros.traveler.bookings.application.port.BookingStore;
import com.serbaros.traveler.bookings.application.port.BookingTrip;
import com.serbaros.traveler.bookings.domain.BookingDetails;
import com.serbaros.traveler.bookings.domain.BookingItem;
import com.serbaros.traveler.bookings.domain.BookingStatus;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.ActivityLog;
import com.serbaros.traveler.shared.application.port.Attachments;
import com.serbaros.traveler.shared.application.port.IdempotencyKeys;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.application.port.TripRates;
import com.serbaros.traveler.shared.domain.ActivityNote;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.FilePurpose;
import com.serbaros.traveler.shared.domain.FileRef;
import com.serbaros.traveler.shared.domain.Page;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.time.Instant;
import java.time.InstantSource;
import java.util.Arrays;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.UnaryOperator;
import java.util.stream.Collectors;

/** Las partidas del viaje. Las reglas son de {@link BookingItem}; aquí van permisos, versión y repeticiones. */
public final class Bookings {

  /** @param receipt {@code null} si no tiene */
  public record View(BookingItem item, FileRef receipt) {}

  /** @param replayed ya estaba creada: es su estado actual */
  public record Created(View view, boolean replayed) {}

  private final BookingStore bookings;
  private final BookingTrip trip;
  private final Attachments attachments;
  private final TripRates rates;
  private final TripAccess access;
  private final TripLock lock;
  private final IdempotencyKeys keys;
  private final ActivityLog activity;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public Bookings(BookingStore bookings, BookingTrip trip, Attachments attachments, TripRates rates,
      TripAccess access, TripLock lock, IdempotencyKeys keys, ActivityLog activity, TransactionRunner transactions,
      InstantSource clock) {
    this.bookings = bookings;
    this.trip = trip;
    this.attachments = attachments;
    this.rates = rates;
    this.access = access;
    this.lock = lock;
    this.keys = keys;
    this.activity = activity;
    this.transactions = transactions;
    this.clock = clock;
  }

  public Page<View> list(CurrentUser user, UUID tripId, Page.Position after, int limit) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      lock.share(tripId);
      var page = Page.of(bookings.list(tripId, after, limit + 1), limit,
          item -> new Page.Position(item.createdAt(), item.id()));
      var receipts = attachments.find(tripId, page.items().stream().map(BookingItem::receiptFileId)
          .filter(Objects::nonNull).collect(Collectors.toSet()));
      return page.with(page.items().stream().map(item -> new View(item, receipts.get(item.receiptFileId()))).toList());
    });
  }

  public View get(CurrentUser user, UUID tripId, UUID id) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      lock.share(tripId);
      return view(tripId, find(tripId, id));
    });
  }

  /** @param routeStopRef la parada a la que pertenece, o {@code null} */
  public Created create(CurrentUser user, UUID tripId, UUID key, UUID id, BookingDetails details, UUID routeStopRef,
      String sourceKey) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.BOOKINGS_EDIT);
      Instant now = clock.instant();
      var repeated = keys.register(new IdempotencyKeys.Request(user.userId(), key, "createBookingItem",
          tripId + " " + Arrays.asList(id, details, routeStopRef, sourceKey), id), now);
      if (repeated.isPresent()) {
        return new Created(view(tripId, bookings.find(tripId, id)
            .orElseThrow(() -> new ProblemException(ProblemCode.IDEMPOTENT_RESULT_GONE))), true);
      }
      if (bookings.find(tripId, id).isPresent()) {
        throw new ProblemException(ProblemCode.ID_ALREADY_EXISTS);
      }
      if (bookings.count(tripId) >= BookingItem.MAX_PER_TRIP) {
        throw new ProblemException(ProblemCode.COLLECTION_LIMIT_REACHED);
      }
      if (routeStopRef != null && !trip.hasStop(tripId, routeStopRef)) {
        throw new ProblemException(ProblemCode.REFERENCE_INVALID);
      }
      BookingItem item = BookingItem.create(
          id, details, routeStopRef, sourceKey, trip.people(tripId), rates.of(tripId), now);
      BookingItem saved = bookings.add(tripId, item, user.userId());
      activity.record(tripId, user.userId(), BookingNotes.created(saved), now);
      return new Created(view(tripId, saved), false);
    });
  }

  public View update(CurrentUser user, UUID tripId, UUID id, int version, BookingDetails details) {
    return change(user, tripId, id, version,
        item -> item.edit(details, trip.people(tripId), rates.of(tripId)), BookingNotes::updated);
  }

  public View setStatus(CurrentUser user, UUID tripId, UUID id, int version, BookingStatus status) {
    return change(user, tripId, id, version,
        item -> item.with(status, trip.people(tripId), rates.of(tripId)), BookingNotes::statusChanged);
  }

  /** El anterior se borra. @param fileId {@code null} lo quita, con su nombre */
  public View setReceipt(CurrentUser user, UUID tripId, UUID id, int version, UUID fileId, String name) {
    return transactions.inTransaction(() -> {
      BookingItem before = open(user, tripId, id, version);
      UUID previous = before.receiptFileId();
      BookingItem after = before.withReceipt(fileId, name);
      if (after.equals(before)) {
        return view(tripId, before);
      }
      boolean replaced = !Objects.equals(previous, fileId);
      if (fileId != null && replaced) {
        attachments.link(tripId, fileId, FilePurpose.BOOKING_RECEIPT);
      }
      Instant now = clock.instant();
      BookingItem saved = bookings.save(tripId, after, user.userId(), now);
      if (previous != null && replaced) {
        attachments.discard(tripId, previous, now);
      }
      activity.record(tripId, user.userId(), BookingNotes.receiptChanged(saved), now);
      return view(tripId, saved);
    });
  }

  public void delete(CurrentUser user, UUID tripId, UUID id, int version) {
    transactions.inTransaction(() -> {
      BookingItem item = open(user, tripId, id, version);
      Instant now = clock.instant();
      bookings.delete(tripId, id);
      if (item.receiptFileId() != null) {
        attachments.discard(tripId, item.receiptFileId(), now);
      }
      activity.record(tripId, user.userId(), BookingNotes.deleted(item), now);
      return null;
    });
  }

  /** Si no cambia nada, ni sube la versión ni se anota. */
  private View change(CurrentUser user, UUID tripId, UUID id, int version, UnaryOperator<BookingItem> work,
      Function<BookingItem, ActivityNote> note) {
    return transactions.inTransaction(() -> {
      BookingItem before = open(user, tripId, id, version);
      BookingItem after = work.apply(before);
      if (after.equals(before)) {
        return view(tripId, before);
      }
      Instant now = clock.instant();
      BookingItem saved = bookings.save(tripId, after, user.userId(), now);
      activity.record(tripId, user.userId(), note.apply(saved), now);
      return view(tripId, saved);
    });
  }

  private BookingItem open(CurrentUser user, UUID tripId, UUID id, int version) {
    lock.lock(tripId);
    access.require(user, tripId, Capability.BOOKINGS_EDIT);
    BookingItem item = find(tripId, id);
    if (item.version() != version) {
      throw ProblemException.versionConflict("BookingItem", id, item.version());
    }
    return item;
  }

  private BookingItem find(UUID tripId, UUID id) {
    return bookings.find(tripId, id).orElseThrow(() -> new ProblemException(ProblemCode.RESOURCE_NOT_FOUND));
  }

  private View view(UUID tripId, BookingItem item) {
    UUID receipt = item.receiptFileId();
    return new View(item, receipt == null ? null : attachments.find(tripId, Set.of(receipt)).get(receipt));
  }
}

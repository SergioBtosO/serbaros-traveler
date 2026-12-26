package com.serbaros.traveler.bookings.infrastructure;

import com.serbaros.traveler.bookings.application.port.BookingStore;
import com.serbaros.traveler.bookings.application.port.GateStore;
import com.serbaros.traveler.bookings.domain.BookingCategory;
import com.serbaros.traveler.bookings.domain.BookingDetails;
import com.serbaros.traveler.bookings.domain.BookingDirection;
import com.serbaros.traveler.bookings.domain.BookingGate;
import com.serbaros.traveler.bookings.domain.BookingItem;
import com.serbaros.traveler.bookings.domain.BookingStatus;
import com.serbaros.traveler.bookings.domain.Participants;
import com.serbaros.traveler.bookings.domain.Payer;
import com.serbaros.traveler.tripimport.application.BundleCodes;
import com.serbaros.traveler.tripimport.application.BundleDraft;
import com.serbaros.traveler.tripimport.application.BundlePart;
import com.serbaros.traveler.tripimport.application.TripBundle;
import java.time.Instant;
import java.util.UUID;

/** La puerta y las partidas de un viaje subido, tal como estaban: ni se vuelven a aprobar ni a sellar. */
public class BundledBookings implements BundlePart {

  private final GateStore gates;
  private final BookingStore bookings;

  public BundledBookings(GateStore gates, BookingStore bookings) {
    this.gates = gates;
    this.bookings = bookings;
  }

  @Override
  public void store(TripBundle bundle, UUID userId, Instant now) {
    var gate = bundle.gate();
    UUID tripId = bundle.trip().id();
    gates.add(new BookingGate(tripId, 1, gate.routeApproved(), gate.budgetApproved(), gate.membersConfirmed(),
        gate.approved(), gate.checklist().stream()
            .map(task -> new BookingGate.ChecklistTask(task.id(), task.text(), task.done())).toList()), userId, now);
    bookings.addAll(tripId, bundle.items().stream().map(BundledBookings::toDomain).toList(), userId, now);
  }

  @Override
  public void read(UUID tripId, UUID userId, BundleDraft into) {
    var gate = gates.find(tripId);
    into.bookings(new TripBundle.Gate(gate.routeApproved(), gate.budgetApproved(), gate.membersConfirmed(),
        gate.approved(), gate.checklist().stream()
            .map(task -> new TripBundle.Task(task.id(), task.text(), task.done())).toList()),
        bookings.list(tripId).stream().map(BundledBookings::toBundle).toList());
  }

  private static TripBundle.Item toBundle(BookingItem item) {
    var details = item.details();
    var source = item.source();
    return new TripBundle.Item(item.id(), item.createdAt(), details.category().toString(),
        details.direction().toString(), details.title(), details.status().toString(), details.cost(),
        details.payer().kind().toString(), details.payer().memberId(), details.participants().mode().toString(),
        details.participants().memberIds(), details.split(), details.startDate(), details.endDate(),
        details.location(), details.code(), details.url(), details.notes(), item.routeStopRef(), item.sourceKey(),
        source == null ? null : new TripBundle.Source(
            source.kind().toString(), source.routeId(), source.stopId(), source.fromStopId()),
        item.manuallyEdited(), item.appliedRate(), item.receiptName(), item.receiptFileId());
  }

  private static BookingItem toDomain(TripBundle.Item item) {
    var details = new BookingDetails(BundleCodes.of(BookingCategory.class, item.category()),
        BundleCodes.of(BookingDirection.class, item.direction()), item.title(),
        BundleCodes.of(BookingStatus.class, item.status()), item.cost(),
        new Payer(BundleCodes.of(Payer.Kind.class, item.payerKind()), item.payerId()),
        new Participants(BundleCodes.of(Participants.Mode.class, item.participantsMode()), item.participants()),
        item.split(), item.startDate(), item.endDate(), item.location(), item.code(), item.url(), item.notes());
    var source = item.source() == null ? null
        : new BookingItem.Source(BundleCodes.of(BookingItem.Source.Kind.class, item.source().kind()),
            item.source().routeId(), item.source().stopId(), item.source().fromStopId());
    return new BookingItem(item.id(), 0, details, item.routeStopRef(), item.sourceKey(), source,
        item.manuallyEdited(), item.appliedRate(), item.receiptFileId(), item.receiptName(), item.createdAt());
  }
}

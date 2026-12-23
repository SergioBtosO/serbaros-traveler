package com.serbaros.traveler.bookings.presentation;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.serbaros.traveler.bookings.application.BookingApproval;
import com.serbaros.traveler.bookings.application.Bookings;
import com.serbaros.traveler.bookings.domain.BookingCategory;
import com.serbaros.traveler.bookings.domain.BookingDetails;
import com.serbaros.traveler.bookings.domain.BookingDirection;
import com.serbaros.traveler.bookings.domain.BookingGate;
import com.serbaros.traveler.bookings.domain.BookingItem;
import com.serbaros.traveler.bookings.domain.BookingStatus;
import com.serbaros.traveler.bookings.domain.Participants;
import com.serbaros.traveler.bookings.domain.Payer;
import com.serbaros.traveler.shared.domain.ExpenseSplit;
import com.serbaros.traveler.shared.domain.FileRef;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.presentation.AppliedRateResponse;
import com.serbaros.traveler.shared.presentation.ReplyHeaders;
import jakarta.servlet.http.HttpServletResponse;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Respuestas de reservas. Lo que coincide con el contrato sale tal cual del dominio. */
final class BookingResponses {

  private BookingResponses() {}

  /** Sin {@code memberId} si no paga un integrante: el contrato no admite la clave. */
  record PayerResponse(Payer.Kind kind, @JsonInclude(JsonInclude.Include.NON_NULL) UUID memberId) {}

  @JsonInclude(JsonInclude.Include.NON_NULL)
  record SplitEntryResponse(UUID memberId, BigDecimal shares, Long amountMinor) {}

  record SplitResponse(ExpenseSplit.Kind kind,
      @JsonInclude(JsonInclude.Include.NON_NULL) List<SplitEntryResponse> entries) {}

  record BookingItemResponse(UUID id, int version, BookingCategory category, BookingDirection direction, String title,
      BookingStatus status, Money cost, PayerResponse payer, Participants participants, SplitResponse split,
      LocalDate startDate, LocalDate endDate, String location, String code, String url, String notes,
      UUID routeStopRef, String sourceKey, BookingItem.Source source, boolean manuallyEdited,
      AppliedRateResponse appliedRate, String receiptName, FileRef receipt) {}

  record BookingItemPage(List<BookingItemResponse> items, String nextCursor) {}

  record BookingGateResponse(int version, boolean routeApproved, boolean budgetApproved, boolean membersConfirmed,
      boolean approved, List<BookingGate.ChecklistTask> checklist) {}

  record ApprovedGateResponse(BookingGateResponse gate, BookingApproval.Summary sync) {}

  static BookingItemResponse body(Bookings.View view) {
    BookingItem item = view.item();
    BookingDetails details = item.details();
    return new BookingItemResponse(item.id(), item.version(), details.category(), details.direction(),
        details.title(), details.status(), details.cost(),
        new PayerResponse(details.payer().kind(), details.payer().memberId()), details.participants(),
        body(details.split()), details.startDate(), details.endDate(), details.location(), details.code(),
        details.url(), details.notes(), item.routeStopRef(), item.sourceKey(), item.source(), item.manuallyEdited(),
        AppliedRateResponse.of(item.appliedRate()), item.receiptName(), view.receipt());
  }

  static BookingItemResponse body(Bookings.View view, HttpServletResponse response) {
    ReplyHeaders.set(response, view.item().version(), false);
    return body(view);
  }

  static BookingItemResponse body(Bookings.Created created, HttpServletResponse response) {
    ReplyHeaders.set(response, created.view().item().version(), created.replayed());
    return body(created.view());
  }

  static BookingGateResponse body(BookingGate gate) {
    return new BookingGateResponse(gate.version(), gate.routeApproved(), gate.budgetApproved(),
        gate.membersConfirmed(), gate.approved(), gate.checklist());
  }

  static BookingGateResponse body(BookingGate gate, HttpServletResponse response) {
    ReplyHeaders.set(response, gate.version(), false);
    return body(gate);
  }

  private static SplitResponse body(ExpenseSplit split) {
    return new SplitResponse(split.kind(), switch (split.kind()) {
      case EQUAL -> null;
      case SHARES -> split.entries().stream().map(entry ->
          new SplitEntryResponse(entry.memberId(), BigDecimal.valueOf(entry.weight(), 2), null)).toList();
      case EXACT -> split.entries().stream().map(entry ->
          new SplitEntryResponse(entry.memberId(), null, entry.weight())).toList();
    });
  }
}

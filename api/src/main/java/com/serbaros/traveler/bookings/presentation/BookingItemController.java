package com.serbaros.traveler.bookings.presentation;

import com.serbaros.traveler.bookings.application.BookingApproval;
import com.serbaros.traveler.bookings.application.Bookings;
import com.serbaros.traveler.bookings.presentation.BookingRequests.BookingItemInput;
import com.serbaros.traveler.bookings.presentation.BookingRequests.BookingStatusRequest;
import com.serbaros.traveler.bookings.presentation.BookingRequests.CreateBookingItemRequest;
import com.serbaros.traveler.bookings.presentation.BookingRequests.CreateExpenseRequest;
import com.serbaros.traveler.bookings.presentation.BookingRequests.ReceiptRequest;
import com.serbaros.traveler.bookings.presentation.BookingRequests.SyncFromRouteRequest;
import com.serbaros.traveler.bookings.presentation.BookingResponses.BookingItemPage;
import com.serbaros.traveler.bookings.presentation.BookingResponses.BookingItemResponse;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.IdempotencyKey;
import com.serbaros.traveler.shared.presentation.PageCursor;
import com.serbaros.traveler.shared.presentation.TripParts;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Las partidas: reserva y gasto a la vez (C3). */
@RestController
@RequestMapping("/api/v1/trips/{tripId}")
public class BookingItemController implements TripParts {

  private final Bookings bookings;
  private final BookingApproval approval;

  public BookingItemController(Bookings bookings, BookingApproval approval) {
    this.bookings = bookings;
    this.approval = approval;
  }

  @Override
  public Map<String, Object> read(CurrentUser user, UUID tripId) {
    return Map.of("bookingItems", listBookingItems(user, tripId, null, PAGE));
  }

  @GetMapping("/booking-items")
  BookingItemPage listBookingItems(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") @Min(1) @Max(200) int limit) {
    var page = bookings.list(user, tripId, PageCursor.decode(cursor), limit);
    return new BookingItemPage(page.items().stream().map(BookingResponses::body).toList(),
        PageCursor.encode(page.next()));
  }

  @PostMapping("/booking-items")
  @ResponseStatus(HttpStatus.CREATED)
  BookingItemResponse createBookingItem(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = IdempotencyKey.HEADER, required = false) String key,
      @Valid @RequestBody CreateBookingItemRequest request, HttpServletResponse response) {
    return BookingResponses.body(bookings.create(user, tripId, IdempotencyKey.required(key), request.id(),
        request.item().toDomain(), request.routeStopRef(), request.sourceKey()), response);
  }

  @PostMapping("/expenses")
  @ResponseStatus(HttpStatus.CREATED)
  BookingItemResponse createBookingExpense(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = IdempotencyKey.HEADER, required = false) String key,
      @Valid @RequestBody CreateExpenseRequest request, HttpServletResponse response) {
    return BookingResponses.body(bookings.create(user, tripId, IdempotencyKey.required(key), request.id(),
        request.toDomain(), null, null), response);
  }

  @PostMapping("/booking-items/sync-from-route")
  BookingApproval.Summary syncRouteBookings(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @Valid @RequestBody SyncFromRouteRequest request) {
    return approval.sync(user, tripId, request.addMissing());
  }

  @GetMapping("/booking-items/{bookingItemId}")
  BookingItemResponse getBookingItem(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID bookingItemId, HttpServletResponse response) {
    return BookingResponses.body(bookings.get(user, tripId, bookingItemId), response);
  }

  @PutMapping("/booking-items/{bookingItemId}")
  BookingItemResponse updateBookingItem(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID bookingItemId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody BookingItemInput request, HttpServletResponse response) {
    return BookingResponses.body(bookings.update(
        user, tripId, bookingItemId, EntityVersion.required(ifMatch), request.toDomain()), response);
  }

  @PutMapping("/booking-items/{bookingItemId}/receipt")
  BookingItemResponse setBookingItemReceipt(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID bookingItemId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody ReceiptRequest request, HttpServletResponse response) {
    return BookingResponses.body(bookings.setReceipt(user, tripId, bookingItemId, EntityVersion.required(ifMatch),
        request.fileId(), request.receiptName()), response);
  }

  @DeleteMapping("/booking-items/{bookingItemId}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void deleteBookingItem(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID bookingItemId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch) {
    bookings.delete(user, tripId, bookingItemId, EntityVersion.required(ifMatch));
  }

  @PutMapping("/booking-items/{bookingItemId}/status")
  BookingItemResponse setBookingItemStatus(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID bookingItemId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody BookingStatusRequest request, HttpServletResponse response) {
    return BookingResponses.body(bookings.setStatus(
        user, tripId, bookingItemId, EntityVersion.required(ifMatch), request.status()), response);
  }
}

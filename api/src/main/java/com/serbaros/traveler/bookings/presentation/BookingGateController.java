package com.serbaros.traveler.bookings.presentation;

import com.serbaros.traveler.bookings.application.BookingApproval;
import com.serbaros.traveler.bookings.domain.BookingGate;
import com.serbaros.traveler.bookings.presentation.BookingRequests.AddChecklistTaskRequest;
import com.serbaros.traveler.bookings.presentation.BookingRequests.ChecklistTaskDoneRequest;
import com.serbaros.traveler.bookings.presentation.BookingRequests.GateCheckRequest;
import com.serbaros.traveler.bookings.presentation.BookingResponses.ApprovedGateResponse;
import com.serbaros.traveler.bookings.presentation.BookingResponses.BookingGateResponse;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.IdempotencyKey;
import com.serbaros.traveler.shared.presentation.ReplyHeaders;
import com.serbaros.traveler.shared.presentation.TripParts;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.Arrays;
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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/trips/{tripId}/booking-gate")
public class BookingGateController implements TripParts {

  private final BookingApproval approval;

  public BookingGateController(BookingApproval approval) {
    this.approval = approval;
  }

  @Override
  public Map<String, Object> read(CurrentUser user, UUID tripId) {
    return Map.of("bookingGate", BookingResponses.body(approval.get(user, tripId)));
  }

  @GetMapping
  BookingGateResponse getBookingGate(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      HttpServletResponse response) {
    return BookingResponses.body(approval.get(user, tripId), response);
  }

  @PutMapping("/checks/{check}")
  BookingGateResponse setGateCheck(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable String check, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody GateCheckRequest request, HttpServletResponse response) {
    var which = Arrays.stream(BookingGate.Check.values()).filter(known -> known.toString().equals(check)).findFirst()
        .orElseThrow(() -> new ProblemException(ProblemCode.REQUEST_INVALID));
    return BookingResponses.body(
        approval.set(user, tripId, EntityVersion.required(ifMatch), which, request.value()), response);
  }

  @PostMapping("/approve")
  ApprovedGateResponse approveBookingGate(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch) {
    var approved = approval.approve(user, tripId, EntityVersion.required(ifMatch));
    return new ApprovedGateResponse(BookingResponses.body(approved.gate()), approved.sync());
  }

  @PostMapping("/reopen")
  BookingGateResponse reopenBookingGate(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch, HttpServletResponse response) {
    return BookingResponses.body(approval.reopen(user, tripId, EntityVersion.required(ifMatch)), response);
  }

  @PostMapping("/checklist")
  @ResponseStatus(HttpStatus.CREATED)
  BookingGateResponse addChecklistTask(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @RequestHeader(name = IdempotencyKey.HEADER, required = false) String key,
      @Valid @RequestBody AddChecklistTaskRequest request, HttpServletResponse response) {
    var created = approval.addTask(user, tripId, EntityVersion.required(ifMatch), IdempotencyKey.required(key),
        request.id(), request.text());
    ReplyHeaders.set(response, created.gate().version(), created.replayed());
    return BookingResponses.body(created.gate());
  }

  @PutMapping("/checklist/{taskId}")
  BookingGateResponse setChecklistTaskDone(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable @Pattern(regexp = BookingRequests.TASK_ID) String taskId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody ChecklistTaskDoneRequest request, HttpServletResponse response) {
    return BookingResponses.body(
        approval.setTaskDone(user, tripId, EntityVersion.required(ifMatch), taskId, request.done()), response);
  }

  @DeleteMapping("/checklist/{taskId}")
  BookingGateResponse removeChecklistTask(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable @Pattern(regexp = BookingRequests.TASK_ID) String taskId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch, HttpServletResponse response) {
    return BookingResponses.body(
        approval.removeTask(user, tripId, EntityVersion.required(ifMatch), taskId), response);
  }
}

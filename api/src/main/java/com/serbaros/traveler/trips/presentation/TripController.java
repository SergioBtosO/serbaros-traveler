package com.serbaros.traveler.trips.presentation;

import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.FileLinkRequest;
import com.serbaros.traveler.shared.presentation.IdempotencyKey;
import com.serbaros.traveler.shared.presentation.PageCursor;
import com.serbaros.traveler.shared.presentation.TripParts;
import com.serbaros.traveler.trips.application.Trips;
import com.serbaros.traveler.trips.presentation.TripRequests.BudgetGoalRequest;
import com.serbaros.traveler.trips.presentation.TripRequests.CreateTripRequest;
import com.serbaros.traveler.trips.presentation.TripRequests.DuplicateTripRequest;
import com.serbaros.traveler.trips.presentation.TripRequests.MemberFieldsRequest;
import com.serbaros.traveler.trips.presentation.TripRequests.TripDefinitionRequest;
import com.serbaros.traveler.trips.presentation.TripResponses.TripResponse;
import com.serbaros.traveler.trips.presentation.TripResponses.TripSummaryPage;
import com.serbaros.traveler.trips.presentation.TripResponses.UpdatedTripDefinition;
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

@RestController
@RequestMapping("/api/v1/trips")
public class TripController implements TripParts {

  private final Trips trips;

  public TripController(Trips trips) {
    this.trips = trips;
  }

  @Override
  public Map<String, Object> read(CurrentUser user, UUID tripId) {
    return Map.of("trip", TripResponses.body(trips.get(user, tripId)));
  }

  @GetMapping
  TripSummaryPage listTrips(@AuthenticationPrincipal CurrentUser user,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") @Min(1) @Max(200) int limit) {
    var page = trips.list(user, PageCursor.decode(cursor), limit);
    return new TripSummaryPage(page.items().stream().map(TripResponses::body).toList(),
        PageCursor.encode(page.next()));
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  TripResponse createTrip(@AuthenticationPrincipal CurrentUser user,
      @RequestHeader(name = IdempotencyKey.HEADER, required = false) String key,
      @Valid @RequestBody CreateTripRequest request, HttpServletResponse response) {
    var organizer = request.organizer();
    return TripResponses.body(trips.create(user, IdempotencyKey.required(key), request.id(),
        request.definition().toDomain(), request.budgetGoal() == null ? null : request.budgetGoal().toDomain(),
        request.firstRouteId(),
        organizer == null ? null : new Trips.Organizer(organizer.memberId(), organizer.name())), response);
  }

  @PostMapping("/{tripId}/duplicate")
  @ResponseStatus(HttpStatus.CREATED)
  TripResponse duplicateTrip(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = IdempotencyKey.HEADER, required = false) String key,
      @Valid @RequestBody DuplicateTripRequest request, HttpServletResponse response) {
    return TripResponses.body(trips.duplicate(user, tripId, IdempotencyKey.required(key), request.newTripId(),
        request.title().orElse(null), request.includePersonalData().orElse(true)), response);
  }

  @GetMapping("/{tripId}")
  TripResponse getTrip(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      HttpServletResponse response) {
    return TripResponses.body(trips.get(user, tripId), response);
  }

  @DeleteMapping("/{tripId}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void deleteTrip(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch) {
    trips.delete(user, tripId, EntityVersion.required(ifMatch));
  }

  @PutMapping("/{tripId}/definition")
  UpdatedTripDefinition updateTripDefinition(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody TripDefinitionRequest request) {
    var redefined = trips.redefine(user, tripId, EntityVersion.required(ifMatch), request.toDomain());
    return new UpdatedTripDefinition(TripResponses.body(redefined.view()), redefined.conversion());
  }

  @PutMapping("/{tripId}/budget-goal")
  TripResponse updateBudgetGoal(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody BudgetGoalRequest request, HttpServletResponse response) {
    return TripResponses.body(trips.setGoal(user, tripId, EntityVersion.required(ifMatch),
        request.goal() == null ? null : request.goal().toDomain()), response);
  }

  @PutMapping("/{tripId}/cover")
  TripResponse setTripCover(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody FileLinkRequest request, HttpServletResponse response) {
    return TripResponses.body(
        trips.setCover(user, tripId, EntityVersion.required(ifMatch), request.fileId()), response);
  }

  @PutMapping("/{tripId}/member-fields")
  TripResponse configureMemberFields(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody MemberFieldsRequest request, HttpServletResponse response) {
    return TripResponses.body(
        trips.configureFields(user, tripId, EntityVersion.required(ifMatch), request.toDomain()), response);
  }
}

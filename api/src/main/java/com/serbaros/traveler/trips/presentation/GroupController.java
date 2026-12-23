package com.serbaros.traveler.trips.presentation;

import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.IdempotencyKey;
import com.serbaros.traveler.trips.application.Trips;
import com.serbaros.traveler.trips.domain.Group;
import com.serbaros.traveler.trips.presentation.TripRequests.SaveGroupRequest;
import com.serbaros.traveler.trips.presentation.TripRequests.AddOriginRequest;
import com.serbaros.traveler.trips.presentation.TripRequests.UpdateOriginRequest;
import com.serbaros.traveler.trips.presentation.TripRequests.SetResidentsRequest;
import com.serbaros.traveler.trips.presentation.TripResponses.TripResponse;
import com.serbaros.traveler.trips.presentation.TripResponses.SavedGroup;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Subgrupos, orígenes y quién vive en cada sitio. */
@RestController
@RequestMapping("/api/v1/trips/{tripId}")
public class GroupController {

  private final Trips trips;

  public GroupController(Trips trips) {
    this.trips = trips;
  }

  @PutMapping("/groups/{groupId}")
  SavedGroup saveGroup(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID groupId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody SaveGroupRequest request) {
    var saved = trips.saveGroup(user, tripId, EntityVersion.required(ifMatch),
        new Group(groupId, request.name(), request.types(), request.memberIds()));
    return new SavedGroup(TripResponses.body(saved.view()), saved.groupId(), saved.merged());
  }

  @DeleteMapping("/groups/{groupId}")
  TripResponse removeGroup(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID groupId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      HttpServletResponse response) {
    return TripResponses.body(trips.removeGroup(user, tripId, EntityVersion.required(ifMatch), groupId), response);
  }

  @PostMapping("/origins")
  @ResponseStatus(HttpStatus.CREATED)
  TripResponse addOrigin(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @RequestHeader(name = IdempotencyKey.HEADER, required = false) String key,
      @Valid @RequestBody AddOriginRequest request, HttpServletResponse response) {
    return TripResponses.body(trips.addOrigin(user, tripId, EntityVersion.required(ifMatch),
        IdempotencyKey.required(key), request.toDomain()), response);
  }

  @PutMapping("/origins/{originId}")
  TripResponse updateOrigin(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID originId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody UpdateOriginRequest request, HttpServletResponse response) {
    return TripResponses.body(trips.updateOrigin(
        user, tripId, EntityVersion.required(ifMatch), originId, request.toDomain()), response);
  }

  @DeleteMapping("/origins/{originId}")
  TripResponse removeOrigin(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID originId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      HttpServletResponse response) {
    return TripResponses.body(
        trips.removeOrigin(user, tripId, EntityVersion.required(ifMatch), originId), response);
  }

  @PutMapping("/residents")
  TripResponse setResidents(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody SetResidentsRequest request, HttpServletResponse response) {
    return TripResponses.body(trips.setResidents(
        user, tripId, EntityVersion.required(ifMatch), request.place(), request.memberIds()), response);
  }
}

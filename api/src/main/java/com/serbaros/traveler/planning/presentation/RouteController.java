package com.serbaros.traveler.planning.presentation;

import com.serbaros.traveler.planning.application.TripPlans;
import com.serbaros.traveler.planning.domain.CustomRates;
import com.serbaros.traveler.planning.presentation.PlanRequests.CreateRouteRequest;
import com.serbaros.traveler.planning.presentation.PlanRequests.RenameRouteRequest;
import com.serbaros.traveler.planning.presentation.PlanRequests.AddStopRequest;
import com.serbaros.traveler.planning.presentation.PlanRequests.StopPositionRequest;
import com.serbaros.traveler.planning.presentation.PlanRequests.StopNightsRequest;
import com.serbaros.traveler.planning.presentation.PlanRequests.StopTransportRequest;
import com.serbaros.traveler.planning.presentation.PlanRequests.LegConnectionRequest;
import com.serbaros.traveler.planning.presentation.PlanRequests.CustomRateRequest;
import com.serbaros.traveler.planning.presentation.PlanRequests.FreeStaysRequest;
import com.serbaros.traveler.planning.presentation.PlanResponses.TripPlanResponse;
import com.serbaros.traveler.planning.presentation.PlanResponses.DeletedRouteResult;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.domain.Codes;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.IdempotencyKey;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Las rutas y sus paradas. */
@RestController
@RequestMapping("/api/v1/trips/{tripId}/plan/routes")
public class RouteController {

  private final TripPlans plans;

  public RouteController(TripPlans plans) {
    this.plans = plans;
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  TripPlanResponse createRoute(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @RequestHeader(name = IdempotencyKey.HEADER, required = false) String key,
      @Valid @RequestBody CreateRouteRequest request, HttpServletResponse response) {
    return PlanBody.of(plans.createRoute(user, tripId, EntityVersion.required(ifMatch), IdempotencyKey.required(key),
        request.id(), request.copyFromRouteId(), request.name().orElse(null)), response);
  }

  @PatchMapping("/{routeId}")
  TripPlanResponse renameRoute(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID routeId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody RenameRouteRequest request, HttpServletResponse response) {
    return PlanBody.of(
        plans.renameRoute(user, tripId, EntityVersion.required(ifMatch), routeId, request.name()), response);
  }

  @DeleteMapping("/{routeId}")
  DeletedRouteResult deleteRoute(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID routeId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch) {
    var result = plans.deleteRoute(user, tripId, EntityVersion.required(ifMatch), routeId);
    return new DeletedRouteResult(PlanResponses.body(result.plan()), result.agendaRouteChanged(), result.gate());
  }

  @PostMapping("/{routeId}/stops")
  @ResponseStatus(HttpStatus.CREATED)
  TripPlanResponse addRouteStop(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID routeId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @RequestHeader(name = IdempotencyKey.HEADER, required = false) String key,
      @Valid @RequestBody AddStopRequest request, HttpServletResponse response) {
    return PlanBody.of(plans.addStop(user, tripId, EntityVersion.required(ifMatch), IdempotencyKey.required(key),
        routeId, request.toStop()), response);
  }

  @DeleteMapping("/{routeId}/stops/{stopId}")
  TripPlanResponse removeRouteStop(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID routeId, @PathVariable UUID stopId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch, HttpServletResponse response) {
    return PlanBody.of(plans.removeStop(user, tripId, EntityVersion.required(ifMatch), routeId, stopId), response);
  }

  @PutMapping("/{routeId}/stops/{stopId}/position")
  TripPlanResponse moveRouteStop(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID routeId, @PathVariable UUID stopId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody StopPositionRequest request, HttpServletResponse response) {
    return PlanBody.of(plans.moveStop(
        user, tripId, EntityVersion.required(ifMatch), routeId, stopId, request.index()), response);
  }

  @PutMapping("/{routeId}/stops/{stopId}/nights")
  TripPlanResponse setStopNights(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID routeId, @PathVariable UUID stopId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody StopNightsRequest request, HttpServletResponse response) {
    return PlanBody.of(plans.setNights(
        user, tripId, EntityVersion.required(ifMatch), routeId, stopId, request.nights()), response);
  }

  @PutMapping("/{routeId}/stops/{stopId}/transport")
  TripPlanResponse setStopTransport(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID routeId, @PathVariable UUID stopId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody StopTransportRequest request, HttpServletResponse response) {
    return PlanBody.of(plans.setTransport(
        user, tripId, EntityVersion.required(ifMatch), routeId, stopId, request.mode()), response);
  }

  @PutMapping("/{routeId}/stops/{stopId}/leg-connection")
  TripPlanResponse setLegConnection(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID routeId, @PathVariable UUID stopId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody LegConnectionRequest request, HttpServletResponse response) {
    return PlanBody.of(plans.connectLeg(
        user, tripId, EntityVersion.required(ifMatch), routeId, stopId, request.connected()), response);
  }

  @PutMapping("/{routeId}/stops/{stopId}/custom-rates/{rateKind}")
  TripPlanResponse setCustomRate(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID routeId, @PathVariable UUID stopId,
      @PathVariable @Pattern(regexp = "lodging|food|leg") String rateKind,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody CustomRateRequest request, HttpServletResponse response) {
    return PlanBody.of(plans.setRate(user, tripId, EntityVersion.required(ifMatch), routeId, stopId,
        Codes.of(CustomRates.Kind.class, rateKind), request.rate() == null ? null : request.rate().toMoney()), response);
  }

  @PostMapping("/{routeId}/reset-custom-rates")
  TripPlanResponse resetCustomRates(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID routeId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      HttpServletResponse response) {
    return PlanBody.of(plans.resetRates(user, tripId, EntityVersion.required(ifMatch), routeId), response);
  }

  @PutMapping("/{routeId}/free-stays")
  TripPlanResponse setFreeStays(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID routeId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody FreeStaysRequest request, HttpServletResponse response) {
    return PlanBody.of(plans.setFreeStays(
        user, tripId, EntityVersion.required(ifMatch), routeId, request.stopIds(), request.free()), response);
  }

  @PostMapping("/{routeId}/clear-map")
  TripPlanResponse clearMap(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID routeId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      HttpServletResponse response) {
    return PlanBody.of(plans.clearMap(user, tripId, EntityVersion.required(ifMatch), routeId), response);
  }
}

package com.serbaros.traveler.planning.presentation;

import com.serbaros.traveler.planning.application.TripPlans;
import com.serbaros.traveler.planning.domain.BudgetSettings;
import com.serbaros.traveler.planning.presentation.PlanRequests.BudgetSettingsRequest;
import com.serbaros.traveler.planning.presentation.PlanRequests.RouteRequest;
import com.serbaros.traveler.planning.presentation.PlanRequests.RouteStyleRequest;
import com.serbaros.traveler.planning.presentation.PlanRequests.SetMyTripStateRequest;
import com.serbaros.traveler.planning.presentation.PlanRequests.ToggleCountryRequest;
import com.serbaros.traveler.planning.presentation.PlanResponses.AgendaRouteResult;
import com.serbaros.traveler.planning.presentation.PlanResponses.MyTripState;
import com.serbaros.traveler.planning.presentation.PlanResponses.ToggledCountry;
import com.serbaros.traveler.planning.presentation.PlanResponses.TripPlanResponse;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.TripParts;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** El plan entero: ruta de agenda, países, estilo y presupuesto. */
@RestController
@RequestMapping("/api/v1/trips/{tripId}")
public class TripPlanController implements TripParts {

  private final TripPlans plans;

  public TripPlanController(TripPlans plans) {
    this.plans = plans;
  }

  @Override
  public Map<String, Object> read(CurrentUser user, UUID tripId) {
    return Map.of("plan", PlanResponses.body(plans.get(user, tripId)),
        "myState", getMyTripState(user, tripId));
  }

  @GetMapping("/plan")
  TripPlanResponse getTripPlan(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      HttpServletResponse response) {
    return PlanBody.of(plans.get(user, tripId), response);
  }

  @GetMapping("/my-state")
  MyTripState getMyTripState(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId) {
    return PlanResponses.body(plans.editingRoute(user, tripId));
  }

  @PutMapping("/my-state")
  MyTripState setMyTripState(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @Valid @RequestBody SetMyTripStateRequest request) {
    return PlanResponses.body(plans.selectEditingRoute(user, tripId, request.editingRouteId()));
  }

  @PutMapping("/plan/agenda-route")
  AgendaRouteResult setAgendaRoute(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody RouteRequest request) {
    var result = plans.setAgendaRoute(user, tripId, EntityVersion.required(ifMatch), request.routeId());
    return new AgendaRouteResult(PlanResponses.body(result.plan()), result.gate());
  }

  @PostMapping("/plan/toggle-country")
  ToggledCountry toggleCountry(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody ToggleCountryRequest request) {
    var result = plans.toggleCountry(user, tripId, EntityVersion.required(ifMatch), request.toDomain());
    return new ToggledCountry(PlanResponses.body(result.plan()), result.outcome());
  }

  @PutMapping("/plan/route-style")
  TripPlanResponse updateRouteStyle(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody RouteStyleRequest request, HttpServletResponse response) {
    return PlanBody.of(plans.setStyle(user, tripId, EntityVersion.required(ifMatch), request.toDomain()), response);
  }

  @PutMapping("/plan/budget-settings")
  TripPlanResponse setBudgetSettings(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody BudgetSettingsRequest request, HttpServletResponse response) {
    return PlanBody.of(plans.setBudget(user, tripId, EntityVersion.required(ifMatch),
        new BudgetSettings(request.tier(), request.displayCurrency())), response);
  }
}

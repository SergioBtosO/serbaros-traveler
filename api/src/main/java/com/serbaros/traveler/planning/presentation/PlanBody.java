package com.serbaros.traveler.planning.presentation;

import com.serbaros.traveler.planning.application.TripPlans;
import com.serbaros.traveler.planning.domain.TripPlan;
import com.serbaros.traveler.planning.presentation.PlanResponses.TripPlanResponse;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.IdempotencyKey;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;

/** El plan con su {@code ETag}. */
final class PlanBody {

  private PlanBody() {}

  static TripPlanResponse of(TripPlan plan, HttpServletResponse response) {
    response.setHeader(HttpHeaders.ETAG, EntityVersion.etag(plan.version()));
    return PlanResponses.body(plan);
  }

  static TripPlanResponse of(TripPlans.Created created, HttpServletResponse response) {
    if (created.replayed()) {
      response.setHeader(IdempotencyKey.REPLAYED, "true");
    }
    return of(created.plan(), response);
  }
}

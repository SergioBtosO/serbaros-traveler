package com.serbaros.traveler.planning.infrastructure;

import com.serbaros.traveler.planning.application.port.PlanStore;
import com.serbaros.traveler.planning.domain.BudgetSettings;
import com.serbaros.traveler.planning.domain.CustomRates;
import com.serbaros.traveler.planning.domain.PaintStyle;
import com.serbaros.traveler.planning.domain.PaintedCountry;
import com.serbaros.traveler.planning.domain.Place;
import com.serbaros.traveler.planning.domain.Route;
import com.serbaros.traveler.planning.domain.RouteStyle;
import com.serbaros.traveler.planning.domain.Stop;
import com.serbaros.traveler.planning.domain.TripPlan;
import com.serbaros.traveler.tripimport.application.BundleCodes;
import com.serbaros.traveler.tripimport.application.BundleDraft;
import com.serbaros.traveler.tripimport.application.BundlePart;
import com.serbaros.traveler.tripimport.application.TripBundle;
import java.time.Instant;
import java.util.UUID;

/** El plan de un viaje subido y la ruta en edición de quien lo sube. */
public class BundledPlan implements BundlePart {

  private final PlanStore plans;

  public BundledPlan(PlanStore plans) {
    this.plans = plans;
  }

  @Override
  public void store(TripBundle bundle, UUID userId, Instant now) {
    var plan = bundle.plan();
    UUID tripId = bundle.trip().id();
    plans.add(new TripPlan(tripId, 1, plan.agendaRouteId(),
        plan.routes().stream().map(route -> new Route(route.id(), route.name(), route.createdAt(),
            route.stops().stream().map(BundledPlan::toDomain).toList())).toList(),
        plan.countries().stream().map(country -> new PaintedCountry(
            country.key(), country.nameEs(), country.nameEn(), toDomain(country.paint()))).toList(),
        new BudgetSettings(BundleCodes.of(BudgetSettings.Tier.class, plan.budgetTier()), plan.displayCurrency()),
        toDomain(plan.style())), userId, now);
    plans.setEditingRoute(tripId, userId, plan.editingRouteId());
  }

  @Override
  public void read(UUID tripId, UUID userId, BundleDraft into) {
    TripPlan plan = plans.find(tripId).orElseThrow();
    RouteStyle style = plan.routeStyle();
    into.plan(new TripBundle.Plan(plan.agendaRouteId(),
        plans.findEditingRoute(tripId, userId).orElse(plan.agendaRouteId()),
        plan.routes().stream().map(route -> new TripBundle.Route(route.id(), route.name(), route.createdAt(),
            route.stops().stream().map(BundledPlan::toBundle).toList())).toList(),
        plan.paintedCountries().stream().map(country -> new TripBundle.Country(
            country.countryKey(), country.nameEs(), country.nameEn(), toBundle(country.paint()))).toList(),
        plan.budget().tier().toString(), plan.budget().displayCurrency(),
        new TripBundle.RouteStyle(style.curveStyle().toString(), style.dashStyle().toString(), style.width(),
            style.curvature(), style.colorMode().toString(), style.color(), style.opacity(), style.showArrows(),
            style.showRoutes())));
  }

  private static TripBundle.Stop toBundle(Stop stop) {
    var place = stop.place();
    var rates = stop.customRates();
    return new TripBundle.Stop(stop.id(), place.name(), place.countryKey(), place.countryNameEs(),
        place.countryNameEn(), place.point(), stop.nights(), stop.transportFromPrev(), stop.connectedFromPrev(),
        rates.lodging(), rates.food(), rates.leg(), toBundle(stop.paint()));
  }

  private static TripBundle.Paint toBundle(PaintStyle paint) {
    return new TripBundle.Paint(paint.color(), paint.category().toString());
  }

  private static Stop toDomain(TripBundle.Stop stop) {
    return new Stop(stop.id(),
        new Place(stop.placeName(), stop.countryKey(), stop.countryNameEs(), stop.countryNameEn(), stop.point()),
        stop.nights(), stop.transportFromPrev(), stop.connectedFromPrev(),
        new CustomRates(stop.lodging(), stop.food(), stop.leg()), toDomain(stop.paint()));
  }

  private static PaintStyle toDomain(TripBundle.Paint paint) {
    return new PaintStyle(paint.color(), BundleCodes.of(PaintStyle.Category.class, paint.category()));
  }

  private static RouteStyle toDomain(TripBundle.RouteStyle style) {
    return new RouteStyle(BundleCodes.of(RouteStyle.Curve.class, style.curve()),
        BundleCodes.of(RouteStyle.Dash.class, style.dash()), style.width(), style.curvature(),
        BundleCodes.of(RouteStyle.ColorMode.class, style.colorMode()), style.color(), style.opacity(),
        style.showArrows(), style.showRoutes());
  }
}

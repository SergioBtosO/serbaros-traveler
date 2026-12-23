package com.serbaros.traveler.planning.presentation;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.serbaros.traveler.planning.application.TripPlans;
import com.serbaros.traveler.planning.domain.BudgetSettings;
import com.serbaros.traveler.planning.domain.PaintStyle;
import com.serbaros.traveler.planning.domain.PaintedCountry;
import com.serbaros.traveler.planning.domain.Place;
import com.serbaros.traveler.planning.domain.RouteStyle.ColorMode;
import com.serbaros.traveler.planning.domain.RouteStyle.Curve;
import com.serbaros.traveler.planning.domain.RouteStyle.Dash;
import com.serbaros.traveler.planning.domain.RouteStyle;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.TransportMode;
import com.serbaros.traveler.shared.presentation.GeoPointRequest;
import com.serbaros.traveler.shared.presentation.HexColor;
import com.serbaros.traveler.shared.presentation.MoneyRequest;
import com.serbaros.traveler.shared.presentation.PatchField;
import com.serbaros.traveler.shared.presentation.Text;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.hibernate.validator.constraints.UniqueElements;

/** Cuerpos de las peticiones del plan. */
final class PlanRequests {

  private static final int NAME_MAX = 200;
  private static final int ROUTE_NAME_MAX = 40;
  private static final int MAX_NIGHTS = 3650;
  private static final int DEFAULT_NIGHTS = 2;

  private PlanRequests() {}

  record PaintStyleRequest(@JsonProperty(required = true) @NotNull @HexColor String color,
      @JsonProperty(required = true) @NotNull PaintStyle.Category category) {

    PaintStyle toDomain() {
      return new PaintStyle(color, category);
    }
  }

  record PlaceRequest(@JsonProperty(required = true) @NotNull @Text(max = NAME_MAX) String name,
      @JsonProperty(required = true) @Size(min = 1) @Text(max = NAME_MAX, blank = true) String countryKey,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX, blank = true) String countryNameEs,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX, blank = true) String countryNameEn,
      @JsonProperty(required = true) @NotNull @Valid GeoPointRequest point) {

    Place toDomain() {
      return new Place(name, countryKey, countryNameEs, countryNameEn, point.toPoint());
    }
  }

  record SetMyTripStateRequest(@JsonProperty(required = true) @NotNull UUID editingRouteId) {}

  record RouteRequest(@JsonProperty(required = true) @NotNull UUID routeId) {}

  record CreateRouteRequest(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) UUID copyFromRouteId,
      PatchField<@NotNull @Text(max = ROUTE_NAME_MAX) String> name) {}

  record RenameRouteRequest(@JsonProperty(required = true) @NotNull @Text(max = ROUTE_NAME_MAX) String name) {}

  record AddStopRequest(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Valid PlaceRequest place,
      @JsonProperty(required = true) @NotNull @Valid PaintStyleRequest paint,
      @JsonProperty(required = true) boolean paintCountry,
      PatchField<@NotNull @Min(0) @Max(MAX_NIGHTS) Integer> nights,
      PatchField<@NotNull TransportMode> transportFromPrev) {

    TripPlans.NewStop toStop() {
      if (paintCountry && place.countryKey() == null) {
        throw new ProblemException(ProblemCode.REQUEST_INVALID); // No se sabe qué país pintar (RN-30).
      }
      return new TripPlans.NewStop(id, place.toDomain(), paint.toDomain(), paintCountry,
          nights.orElse(DEFAULT_NIGHTS), transportFromPrev.orElse(null));
    }
  }

  record StopPositionRequest(@JsonProperty(required = true) @Min(0) @Max(99) int index) {}

  record StopNightsRequest(@JsonProperty(required = true) @Min(0) @Max(MAX_NIGHTS) int nights) {}

  record StopTransportRequest(@JsonProperty(required = true) @NotNull TransportMode mode) {}

  record LegConnectionRequest(@JsonProperty(required = true) boolean connected) {}

  record CustomRateRequest(@JsonProperty(required = true) @Valid MoneyRequest rate) {}

  record FreeStaysRequest(
      @JsonProperty(required = true) @NotNull @Size(min = 1, max = 100) @UniqueElements List<@NotNull UUID> stopIds,
      @JsonProperty(required = true) boolean free) {}

  record ToggleCountryRequest(
      @JsonProperty(required = true) @NotEmpty @Text(max = NAME_MAX, blank = true) String countryKey,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX, blank = true) String nameEs,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX, blank = true) String nameEn,
      @JsonProperty(required = true) @NotNull @Valid PaintStyleRequest brush) {

    PaintedCountry toDomain() {
      return new PaintedCountry(countryKey, nameEs, nameEn, brush.toDomain());
    }
  }

  /** El máximo de {@code width} solo descarta un infinito, que no se puede guardar. */
  record RouteStyleRequest(@JsonProperty(required = true) @NotNull Curve curveStyle,
      @JsonProperty(required = true) @NotNull Dash dashStyle,
      @JsonProperty(required = true) @DecimalMin(value = "0", inclusive = false) @DecimalMax("1E300") double width,
      @JsonProperty(required = true) @DecimalMin("0") @DecimalMax("85") double curvature,
      @JsonProperty(required = true) @NotNull ColorMode colorMode,
      @JsonProperty(required = true) @NotNull @HexColor String color,
      @JsonProperty(required = true) @DecimalMin("0") @DecimalMax("1") double opacity,
      @JsonProperty(required = true) boolean showArrows, @JsonProperty(required = true) boolean showRoutes) {

    RouteStyle toDomain() {
      return new RouteStyle(
          curveStyle, dashStyle, width, curvature, colorMode, color, opacity, showArrows, showRoutes);
    }
  }

  record BudgetSettingsRequest(@JsonProperty(required = true) @NotNull BudgetSettings.Tier tier,
      @JsonProperty(required = true) @NotNull Currency displayCurrency) {}
}

package com.serbaros.traveler.shared.presentation;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.serbaros.traveler.shared.domain.GeoPoint;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;

public record GeoPointRequest(
    @JsonProperty(required = true) @DecimalMin("-90") @DecimalMax("90") double lat,
    @JsonProperty(required = true) @DecimalMin("-180") @DecimalMax("180") double lon) {

  public GeoPoint toPoint() {
    return new GeoPoint(lat, lon);
  }
}

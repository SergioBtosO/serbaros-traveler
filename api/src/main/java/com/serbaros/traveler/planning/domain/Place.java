package com.serbaros.traveler.planning.domain;

import com.serbaros.traveler.shared.domain.GeoPoint;

/** @param countryKey {@code null} si no se conoce */
public record Place(String name, String countryKey, String countryNameEs, String countryNameEn, GeoPoint point) {

  public Place {
    name = name.strip();
    countryNameEs = countryNameEs.strip();
    countryNameEn = countryNameEn.strip();
  }
}

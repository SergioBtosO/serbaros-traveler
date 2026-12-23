package com.serbaros.traveler.shared.domain;

/** Coordenadas WGS84. */
public record GeoPoint(double lat, double lon) {

  private static final double EARTH_RADIUS_KM = 6371;

  /** Círculo máximo (Haversine). */
  public double kmTo(GeoPoint other) {
    double halfLat = Math.toRadians(other.lat - lat) / 2;
    double halfLon = Math.toRadians(other.lon - lon) / 2;
    double h = Math.pow(Math.sin(halfLat), 2)
        + Math.cos(Math.toRadians(lat)) * Math.cos(Math.toRadians(other.lat)) * Math.pow(Math.sin(halfLon), 2);
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
  }
}

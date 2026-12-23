package com.serbaros.traveler.planning.domain;

/** @param countryKey la del atlas de la app */
public record PaintedCountry(String countryKey, String nameEs, String nameEn, PaintStyle paint) {

  public PaintedCountry {
    nameEs = nameEs.strip();
    nameEn = nameEn.strip();
  }
}

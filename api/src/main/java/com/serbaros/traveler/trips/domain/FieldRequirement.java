package com.serbaros.traveler.trips.domain;

import java.util.Locale;

public enum FieldRequirement {
  OPTIONAL, REQUIRED;

  @Override
  public String toString() {
    return name().toLowerCase(Locale.ROOT);
  }
}

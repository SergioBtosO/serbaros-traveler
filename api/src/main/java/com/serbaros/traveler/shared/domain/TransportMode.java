package com.serbaros.traveler.shared.domain;

import java.util.Locale;

public enum TransportMode {
  PLANE, TRAIN, BUS, CAR, MOTO, WALK, SHIP;

  @Override
  public String toString() {
    return name().toLowerCase(Locale.ROOT);
  }
}

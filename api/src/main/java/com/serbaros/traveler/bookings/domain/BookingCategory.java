package com.serbaros.traveler.bookings.domain;

import java.util.Locale;

public enum BookingCategory {
  LODGING, TRANSPORT, ACTIVITIES, FOOD, OTHER;

  @Override
  public String toString() {
    return name().toLowerCase(Locale.ROOT);
  }
}

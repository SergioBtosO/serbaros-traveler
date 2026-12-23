package com.serbaros.traveler.bookings.domain;

import java.util.Locale;

public enum BookingStatus {
  PENDING, RESERVED, PAID;

  @Override
  public String toString() {
    return name().toLowerCase(Locale.ROOT);
  }
}

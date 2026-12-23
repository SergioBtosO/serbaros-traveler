package com.serbaros.traveler.bookings.domain;

import java.util.Locale;

/** Un gasto, o un ingreso o devolución, que resta. */
public enum BookingDirection {
  EXPENSE, INCOME;

  @Override
  public String toString() {
    return name().toLowerCase(Locale.ROOT);
  }
}

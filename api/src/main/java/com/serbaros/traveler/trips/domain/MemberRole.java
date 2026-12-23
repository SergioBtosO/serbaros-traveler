package com.serbaros.traveler.trips.domain;

import java.util.Locale;

public enum MemberRole {
  ORGANIZER, TRAVELER, PARTNER, GUEST;

  @Override
  public String toString() {
    return name().toLowerCase(Locale.ROOT);
  }
}

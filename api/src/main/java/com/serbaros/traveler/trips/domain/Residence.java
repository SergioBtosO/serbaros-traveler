package com.serbaros.traveler.trips.domain;

import java.util.Locale;
import java.util.UUID;

/** Dónde vive un integrante. @param originId solo con {@link Kind#ORIGIN} */
public record Residence(Kind kind, UUID originId) {

  public enum Kind {
    NONE, ORIGIN, DESTINATION;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  public static final Residence NONE = new Residence(Kind.NONE, null);
  public static final Residence DESTINATION = new Residence(Kind.DESTINATION, null);

  public static Residence origin(UUID originId) {
    return new Residence(Kind.ORIGIN, originId);
  }
}

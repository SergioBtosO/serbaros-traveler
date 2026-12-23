package com.serbaros.traveler.bookings.domain;

import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Entre quiénes se reparte.
 *
 * @param mode {@code AUTO}: quienes están en esa parte de la ruta; {@code memberIds} es el último cálculo
 */
public record Participants(Mode mode, List<UUID> memberIds) {

  public enum Mode {
    AUTO, MANUAL;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  public Participants {
    memberIds = List.copyOf(memberIds);
  }

  /** Las mismas personas y el mismo modo, en cualquier orden. */
  boolean sameAs(Participants other) {
    return mode == other.mode && Set.copyOf(memberIds).equals(Set.copyOf(other.memberIds));
  }
}

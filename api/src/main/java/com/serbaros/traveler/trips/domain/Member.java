package com.serbaros.traveler.trips.domain;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

/** Una persona del viaje, tenga cuenta o no. Su papel es descriptivo: no da permisos ({@code D-84}). */
public record Member(UUID id, String name, MemberRole role, Status status, String color, Residence livesIn,
    Itinerary itinerary) {

  /** {@code INACTIVE} es la baja ({@code D-16}): conserva su historial, sus grupos y su saldo. */
  public enum Status {
    CONFIRMED, PENDING, INACTIVE;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  private static final List<String> PALETTE = List.of(
      "#22d3ee", "#fbbf24", "#10b981", "#f43f5e", "#84cc16", "#38bdf8", "#fb923c", "#ec4899");

  public Member {
    name = name.strip();
  }

  /** El que toca a quien ocupa esa posición, desde 0 (RN-14). */
  public static String paletteColor(int position) {
    return PALETTE.get(position % PALETTE.size());
  }

  Member with(Status newStatus) {
    return new Member(id, name, role, newStatus, color, livesIn, itinerary);
  }

  Member with(Residence residence) {
    return new Member(id, name, role, status, color, residence, itinerary);
  }
}

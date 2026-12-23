package com.serbaros.traveler.shared.domain;

import java.util.Locale;
import java.util.UUID;

/**
 * Lo que un caso de uso anota en la bitácora del viaje (RN-10). A los integrantes se les cita con
 * {@link #member}, nunca por su nombre (ADR-007).
 */
public record ActivityNote(Category category, String text) {

  private static final int TEXT_MAX = 2000;

  /** Lo escribe el servidor: si una lista de nombres no cabe, se corta. */
  public ActivityNote {
    if (text.codePointCount(0, text.length()) > TEXT_MAX) {
      text = text.substring(0, text.offsetByCodePoints(0, TEXT_MAX - 1)) + "…";
    }
  }

  public enum Category {
    ROUTE, BUDGET, MEMBER, TRIP, BOOKING, AGENDA, BALANCE;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  public static String member(UUID memberId) {
    return "{{m:" + memberId + "}}";
  }
}

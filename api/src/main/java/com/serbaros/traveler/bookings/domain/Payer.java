package com.serbaros.traveler.bookings.domain;

import java.util.Locale;
import java.util.UUID;

/**
 * Quién paga. Con {@code NONE}, nadie todavía: la partida es prevista ({@code D-14}).
 *
 * @param memberId solo con {@code MEMBER}
 */
public record Payer(Kind kind, UUID memberId) {

  public enum Kind {
    MEMBER, FUND, NONE;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  public static final Payer NONE = new Payer(Kind.NONE, null);
  public static final Payer FUND = new Payer(Kind.FUND, null);

  public Payer {
    if ((kind == Kind.MEMBER) != (memberId != null)) {
      throw new IllegalArgumentException("Pagador incoherente");
    }
  }

  public static Payer member(UUID memberId) {
    return new Payer(Kind.MEMBER, memberId);
  }
}

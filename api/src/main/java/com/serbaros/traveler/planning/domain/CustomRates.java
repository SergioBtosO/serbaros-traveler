package com.serbaros.traveler.planning.domain;

import com.serbaros.traveler.shared.domain.Money;
import java.util.Locale;

/** Tarifas propias de una parada (RN-33). {@code null} es «usar la estimación» y no equivale a 0. */
public record CustomRates(Money lodging, Money food, Money leg) {

  public enum Kind {
    LODGING, FOOD, LEG;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  public static final CustomRates NONE = new CustomRates(null, null, null);

  CustomRates with(Kind kind, Money rate) {
    return switch (kind) {
      case LODGING -> new CustomRates(rate, food, leg);
      case FOOD -> new CustomRates(lodging, rate, leg);
      case LEG -> new CustomRates(lodging, food, rate);
    };
  }
}

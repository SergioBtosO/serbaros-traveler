package com.serbaros.traveler.planning.domain;

import com.serbaros.traveler.shared.domain.Currency;
import java.util.Locale;

/** Con qué estilo se estima el presupuesto y en qué moneda se muestra. */
public record BudgetSettings(Tier tier, Currency displayCurrency) {

  public enum Tier {
    BUDGET, MID, COMFORT;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }
}

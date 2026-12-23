package com.serbaros.traveler.trips.domain;

import com.serbaros.traveler.shared.domain.Money;
import java.util.Locale;

/** Meta de presupuesto (RN-06). El importe es siempre mayor que 0: sin meta es {@code null}. */
public record BudgetGoal(Scope scope, Money amount) {

  public enum Scope {
    PERSON, GROUP;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }
}

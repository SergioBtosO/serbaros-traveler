package com.serbaros.traveler.planning.domain;

import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.Money;

/**
 * Lo que cuesta por persona dormir en una parada y llegar a ella (RN-33 a RN-35), en la moneda del
 * presupuesto. Se convierte una sola vez y con la tabla de referencia, no con las tasas del viaje.
 */
public final class CostEstimate {

  private CostEstimate() {}

  /** Todas las noches, con su tarifa propia o la de las tablas. */
  public static Money lodging(Stop stop, BudgetSettings budget) {
    Money rate = stop.customRates().lodging() != null ? stop.customRates().lodging()
        : euros(ReferenceRates.lodging(stop.place(), budget.tier()));
    return rate.times(stop.nights(), budget.displayCurrency());
  }

  /** @param previous {@code null} en la primera parada; @return {@code null} si no hay trayecto o está cortado */
  public static Money leg(Stop previous, Stop stop, BudgetSettings budget) {
    if (previous == null || !stop.connectedFromPrev()) {
      return null;
    }
    Money rate = stop.customRates().leg() != null ? stop.customRates().leg()
        : euros(ReferenceRates.leg(previous.place(), stop.place(), stop.transportFromPrev(), budget.tier()));
    return rate.times(1, budget.displayCurrency());
  }

  private static Money euros(long euros) {
    return new Money(euros * 100, Currency.EUR);
  }
}

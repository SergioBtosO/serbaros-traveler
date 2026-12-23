package com.serbaros.traveler.finance.domain;

import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.RateFraction;
import com.serbaros.traveler.shared.domain.RateTable;
import java.util.Map;
import java.util.UUID;

/**
 * Las tasas propias de un viaje. Restablecerlas las borra, pero la versión sigue: así ningún {@code trip-<n>}
 * nombra dos tablas distintas.
 *
 * @param version 0 si nunca ha tenido
 */
public record ExchangeRates(UUID tripId, int version, Map<Currency, RateFraction> overrides) {

  public ExchangeRates {
    overrides = Map.copyOf(overrides);
  }

  public static ExchangeRates none(UUID tripId) {
    return new ExchangeRates(tripId, 0, Map.of());
  }

  /** La tabla que se aplica ahora. */
  public RateTable table() {
    return overrides.isEmpty() ? RateTable.LEGACY : new RateTable("trip-" + version, overrides);
  }

  public ExchangeRates with(Map<Currency, RateFraction> rates) {
    return new ExchangeRates(tripId, version, rates);
  }
}

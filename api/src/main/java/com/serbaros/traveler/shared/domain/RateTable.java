package com.serbaros.traveler.shared.domain;

import java.util.Map;

/** Unidades de cada moneda por 1 EUR. {@code overrides} son las propias del viaje; las demás, las de referencia. */
public record RateTable(String version, Map<Currency, RateFraction> overrides) {

  /** La tabla de referencia (ADR-018, ADR-024). */
  public static final RateTable LEGACY = new RateTable(Currency.RATES_VERSION, Map.of());

  public RateTable {
    overrides = Map.copyOf(overrides);
    if (overrides.containsKey(Currency.EUR)) {
      throw new IllegalArgumentException("El euro vale siempre 1");
    }
  }

  public RateFraction rate(Currency currency) {
    return overrides.getOrDefault(currency, currency.legacyRate());
  }

  /** La tasa que se sella en un importe nuevo de esa moneda. */
  public AppliedRate toEur(Currency from) {
    RateFraction units = rate(from);
    return new AppliedRate(version, from, Currency.EUR, new RateFraction(units.denominator(), units.numerator()));
  }
}

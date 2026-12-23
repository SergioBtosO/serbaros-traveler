package com.serbaros.traveler.shared.domain;

import java.math.BigInteger;

/**
 * La tasa a EUR con que se registró un importe ({@code D-48}). Se guarda con él: cambiar después las tasas del
 * viaje no lo mueve.
 *
 * @param rate unidades de {@code to} por cada una de {@code from}
 */
public record AppliedRate(String tableVersion, Currency from, Currency to, RateFraction rate) {

  /**
   * Lo máximo que cuenta un solo importe en los saldos: unos 9.000 millones de euros. Con los límites de
   * partidas, pagos y aportes, ninguna suma se sale de lo que admite el contrato.
   */
  public static final long MAX_EUR_MINOR = Money.MAX / 10_000;

  public AppliedRate {
    if (to != Currency.EUR) {
      throw new IllegalArgumentException("Las tasas selladas son siempre a EUR");
    }
  }

  /** Céntimos de EUR, con un solo redondeo y sin pasar de {@link #MAX_EUR_MINOR}. */
  public long toEurMinor(Money amount) {
    if (amount.currency() != from) {
      throw new IllegalArgumentException("La tasa no es de la moneda del importe");
    }
    return rate.apply(amount.amountMinor()).min(BigInteger.valueOf(MAX_EUR_MINOR)).longValueExact();
  }
}

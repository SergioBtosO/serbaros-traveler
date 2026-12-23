package com.serbaros.traveler.shared.domain;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.math.RoundingMode;

/** Las 12 monedas (ADR-024), todas con escala 2, y cuánto vale 1 EUR en cada una (ADR-018). */
public enum Currency {
  EUR(1, 1), USD(108, 100), COP(4650, 1), GBP(85, 100), MXN(215, 10), JPY(165, 1), CHF(94, 100),
  CAD(150, 100), BRL(63, 10), ARS(1100, 1), CLP(1050, 1), PEN(405, 100);

  /** Versión de esta tabla de tasas. */
  public static final String RATES_VERSION = "legacy-2026-11";

  private final long numerator;
  private final long denominator;

  Currency(long numerator, long denominator) {
    this.numerator = numerator;
    this.denominator = denominator;
  }

  /** Unidades por 1 EUR en la tabla de referencia. */
  RateFraction legacyRate() {
    return new RateFraction(numerator, denominator);
  }

  /** En enteros y con un solo redondeo, al par ({@code D-13}). */
  BigInteger convert(BigInteger amountMinor, Currency to) {
    if (to == this) {
      return amountMinor;
    }
    var dividend = amountMinor
        .multiply(BigInteger.valueOf(to.numerator)).multiply(BigInteger.valueOf(denominator));
    var divisor = BigInteger.valueOf(to.denominator).multiply(BigInteger.valueOf(numerator));
    return new BigDecimal(dividend).divide(new BigDecimal(divisor), 0, RoundingMode.HALF_EVEN).toBigInteger();
  }
}

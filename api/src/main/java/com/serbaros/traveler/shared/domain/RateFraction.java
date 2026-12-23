package com.serbaros.traveler.shared.domain;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.math.RoundingMode;
import java.util.regex.Pattern;

/** Una tasa exacta, sin simplificar: {@code num/den}, con 18 cifras por término como máximo ({@code D-48}). */
public record RateFraction(long numerator, long denominator) {

  private static final Pattern TEXT = Pattern.compile("(?!0+/)[0-9]{1,18}/(?!0+$)[0-9]{1,18}");

  public RateFraction {
    if (numerator <= 0 || denominator <= 0) {
      throw new IllegalArgumentException("Tasa no positiva");
    }
  }

  /** @throws IllegalArgumentException si no es una fracción positiva */
  public static RateFraction parse(String text) {
    if (!TEXT.matcher(text).matches()) {
      throw new IllegalArgumentException("Tasa no válida");
    }
    int bar = text.indexOf('/');
    return new RateFraction(Long.parseLong(text.substring(0, bar)), Long.parseLong(text.substring(bar + 1)));
  }

  /** Con un solo redondeo, al par ({@code D-13}). */
  BigInteger apply(long amountMinor) {
    var dividend = BigInteger.valueOf(amountMinor).multiply(BigInteger.valueOf(numerator));
    return new BigDecimal(dividend).divide(BigDecimal.valueOf(denominator), 0, RoundingMode.HALF_EVEN).toBigInteger();
  }

  /** Decimal con 6 cifras como máximo, para textos: {@code 1.08}. */
  public String decimal() {
    return BigDecimal.valueOf(numerator).divide(BigDecimal.valueOf(denominator), 6, RoundingMode.HALF_EVEN)
        .stripTrailingZeros().toPlainString();
  }

  @Override
  public String toString() {
    return numerator + "/" + denominator;
  }
}

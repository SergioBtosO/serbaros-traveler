package com.serbaros.traveler.shared.domain;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.Locale;

/** Un importe en unidades menores. */
public record Money(long amountMinor, Currency currency) {

  /** El mayor entero que JavaScript representa sin perder precisión. */
  public static final long MAX = 9_007_199_254_740_991L;

  public Money {
    if (amountMinor < -MAX || amountMinor > MAX) {
      throw new ArithmeticException("Importe fuera de rango");
    }
  }

  /** Como lo escribe la app (D-50): «1.202,00 €», «500.000 COP». */
  public String display() {
    var symbols = new DecimalFormatSymbols(Locale.ROOT);
    symbols.setGroupingSeparator('.');
    symbols.setDecimalSeparator(',');
    String pattern = switch (currency) {
      case COP, JPY, CLP -> "#,##0";
      default -> "#,##0.00";
    };
    String symbol = switch (currency) {
      case EUR -> "€";
      case USD -> "US$";
      default -> currency.name();
    };
    // DecimalFormat redondea al par, como el resto del dinero (D-13).
    return new DecimalFormat(pattern, symbols).format(BigDecimal.valueOf(amountMinor, 2)) + '\u00a0' + symbol;
  }

  /** @throws ArithmeticException si el resultado no cabe */
  public Money convertTo(Currency to) {
    return to == currency ? this : new Money(currency.convert(BigInteger.valueOf(amountMinor), to).longValueExact(), to);
  }

  /**
   * Varias veces este importe, convertido una sola vez con la tabla de referencia. Es una estimación: si no
   * cabe, se queda en {@link #MAX}.
   */
  public Money times(long quantity, Currency to) {
    BigInteger total = currency.convert(BigInteger.valueOf(amountMinor).multiply(BigInteger.valueOf(quantity)), to);
    return new Money(total.min(BigInteger.valueOf(MAX)).longValueExact(), to);
  }
}

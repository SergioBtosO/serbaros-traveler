package com.serbaros.traveler.finance.domain;

import com.serbaros.traveler.shared.domain.AppliedRate;
import com.serbaros.traveler.shared.domain.ExpenseSplit;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.RateTable;
import java.util.List;
import java.util.UUID;

/**
 * Una partida vista desde los saldos (C3), ya en céntimos de EUR.
 *
 * @param actual gasto real ({@code D-14}); el previsto no entra en los saldos
 * @param income un ingreso o una devolución: resta
 * @param payerId {@code null} si paga el fondo o no consta nadie
 */
public record Expense(String category, boolean actual, boolean income, long eurMinor, UUID payerId,
    boolean paidByFund, List<UUID> participants, ExpenseSplit split) {

  /**
   * En céntimos de EUR, con la tasa que se selló. Sin ella, lo real usa la tabla de referencia y lo previsto, la
   * del viaje ({@code D-48}).
   *
   * @param stored {@code null} si no tiene
   */
  public static long eurMinor(Money amount, AppliedRate stored, boolean actual, RateTable trip) {
    AppliedRate rate = stored != null ? stored : (actual ? RateTable.LEGACY : trip).toEur(amount.currency());
    return rate.toEurMinor(amount);
  }

  long signed() {
    return income ? -eurMinor : eurMinor;
  }
}

package com.serbaros.traveler.bookings.application;

import com.serbaros.traveler.shared.domain.AppliedRate;
import com.serbaros.traveler.shared.domain.ExpenseSplit;
import com.serbaros.traveler.shared.domain.Money;
import java.util.List;
import java.util.UUID;

/** Las partidas vistas como gastos (C3), para {@code finance}. No comprueba permisos. */
public interface TripExpenses {

  /**
   * @param actual gasto real; el previsto no entra en los saldos ({@code D-14})
   * @param income resta
   * @param appliedRate {@code null} si no tiene tasa sellada
   * @param payerId {@code null} si paga el fondo o no consta nadie
   * @param participants vacío si es previsto
   */
  record TripExpense(UUID id, int version, String category, boolean actual, boolean income, Money amount,
      AppliedRate appliedRate, UUID payerId, boolean paidByFund, List<UUID> participants, ExpenseSplit split) {}

  List<TripExpense> of(UUID tripId);
}

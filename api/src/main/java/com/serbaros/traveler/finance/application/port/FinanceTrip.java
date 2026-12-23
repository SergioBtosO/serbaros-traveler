package com.serbaros.traveler.finance.application.port;

import com.serbaros.traveler.finance.domain.Expense;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.RateTable;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Lo que las finanzas miran del viaje, su puerta y sus partidas. */
public interface FinanceTrip {

  /**
   * @param members en orden de alta, con los de baja
   * @param expenseVersions versión de cada partida
   * @param expenses en EUR
   */
  record Money(int tripVersion, List<UUID> members, Set<UUID> active, boolean routeApproved, Currency displayCurrency,
      Map<UUID, Integer> expenseVersions, List<Expense> expenses) {}

  /** @param rates las vigentes: con ellas se convierte lo previsto */
  Money read(UUID tripId, RateTable rates);

  boolean routeApproved(UUID tripId);
}

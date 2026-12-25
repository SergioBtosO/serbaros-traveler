package com.serbaros.traveler.tripimport.application;

import com.serbaros.traveler.shared.application.CurrentUser;
import java.util.Map;
import java.util.UUID;

/** Los saldos que calcula el servidor con lo que acaba de guardar. */
public interface BundleBalances {

  /** Saldo neto de cada integrante, también de baja, en céntimos de EUR. */
  Map<UUID, Long> of(CurrentUser user, UUID tripId);
}

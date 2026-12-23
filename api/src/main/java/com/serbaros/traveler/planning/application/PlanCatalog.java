package com.serbaros.traveler.planning.application;

import com.serbaros.traveler.shared.domain.Currency;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;

/** El plan de un viaje, para otros módulos. No comprueba permisos. */
public interface PlanCatalog {

  /** Con una ruta vacía. */
  void create(UUID tripId, UUID firstRouteId, Currency currency, UUID createdBy, Instant now);

  /** Si todas son paradas de alguna ruta de ese viaje. */
  boolean haveStops(UUID tripId, Set<UUID> stopIds);
}

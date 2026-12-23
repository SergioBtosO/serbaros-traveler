package com.serbaros.traveler.trips.application.port;

import com.serbaros.traveler.shared.domain.Currency;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;

/** Lo que un viaje tiene en los módulos que dependen de {@code trips}. Los conecta {@code bootstrap}. */
public interface TripParts {

  /** El plan, con una ruta vacía, y la puerta de reservas. */
  void create(UUID tripId, UUID firstRouteId, Currency currency, UUID createdBy, Instant now);

  /** Si todas son paradas de alguna ruta del viaje. */
  boolean haveStops(UUID tripId, Set<UUID> stopIds);
}

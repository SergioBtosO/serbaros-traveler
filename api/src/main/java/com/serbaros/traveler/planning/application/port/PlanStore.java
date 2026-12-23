package com.serbaros.traveler.planning.application.port;

import com.serbaros.traveler.planning.domain.TripPlan;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface PlanStore {

  Optional<TripPlan> find(UUID tripId);

  /** Guarda lo que cambia y sube la versión. Si ya no es la leída, {@code VERSION_CONFLICT}. */
  TripPlan save(TripPlan before, TripPlan after, UUID changedBy, Instant now);

  /** La ruta que eligió. Vacío si no eligió ninguna o ya no existe. */
  Optional<UUID> findEditingRoute(UUID tripId, UUID userId);

  void setEditingRoute(UUID tripId, UUID userId, UUID routeId);
}

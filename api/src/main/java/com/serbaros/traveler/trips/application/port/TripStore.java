package com.serbaros.traveler.trips.application.port;

import com.serbaros.traveler.shared.domain.Page;
import com.serbaros.traveler.trips.domain.Trip;
import com.serbaros.traveler.trips.domain.TripSummary;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Los viajes con sus integrantes, orígenes y subgrupos. */
public interface TripStore {

  Optional<Trip> find(UUID tripId);

  /** De esos viajes, por fecha de alta. {@code after} es {@code null} en la primera página. */
  List<TripSummary> list(Collection<UUID> tripIds, Page.Position after, int max);

  /** {@code false} si ese id ya es de otro viaje. */
  boolean add(Trip trip, UUID createdBy);

  /**
   * Guarda lo que cambia y sube la versión. Si ya no es la leída, {@code VERSION_CONFLICT}. Quitar a un
   * integrante con partidas, pagos o aportes lanza {@code MEMBER_HAS_REFERENCES}.
   */
  Trip save(Trip before, Trip after, UUID changedBy, Instant now);

  /** Con todo lo que cuelga de él. */
  void delete(UUID tripId);
}

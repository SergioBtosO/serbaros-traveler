package com.serbaros.traveler.trips.application.port;

import com.serbaros.traveler.trips.domain.Cover;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/** Los archivos son de {@code files}. */
public interface TripFiles {

  /** Las portadas de varios viajes. */
  Map<UUID, Cover> covers(Map<UUID, UUID> fileByTrip);

  /** Antes de borrar el viaje: sus archivos se borran después. */
  void discardAll(UUID tripId, Instant now);
}

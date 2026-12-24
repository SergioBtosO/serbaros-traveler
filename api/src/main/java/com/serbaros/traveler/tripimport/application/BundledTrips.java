package com.serbaros.traveler.tripimport.application;

import java.time.Instant;
import java.util.UUID;

/** El viaje y su gente: va antes que todas las {@link BundlePart}, que lo citan. */
public interface BundledTrips {

  /** {@code false} si ese id ya es de otro viaje: entonces no guarda nada. */
  boolean add(TripBundle bundle, UUID userId, Instant now);
}

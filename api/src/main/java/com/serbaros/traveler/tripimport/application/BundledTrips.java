package com.serbaros.traveler.tripimport.application;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** El viaje y su gente: va antes que todas las {@link BundlePart}, que lo citan. */
public interface BundledTrips {

  /** {@code false} si ese id ya es de otro viaje: entonces no guarda nada. */
  boolean add(TripBundle bundle, UUID userId, Instant now);

  TripBundle.TripData read(UUID tripId);

  /** Los datos personales de esos integrantes. Falta quien no tenga. */
  List<TripBundle.PersonalData> readPersonalData(UUID tripId, Set<UUID> memberIds);
}

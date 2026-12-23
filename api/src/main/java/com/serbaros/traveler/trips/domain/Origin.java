package com.serbaros.traveler.trips.domain;

import com.serbaros.traveler.shared.domain.GeoPoint;
import com.serbaros.traveler.shared.domain.TransportMode;
import java.util.UUID;

/** Ciudad donde viven integrantes, fuera de la ruta. Su nombre no se repite en el viaje (RN-15). */
public record Origin(UUID id, String name, String countryName, GeoPoint point, Preferences preferences) {

  /** Lo que heredan sus integrantes. Las paradas son referencias blandas, como en {@link Itinerary}. */
  public record Preferences(UUID joinStopId, UUID leaveStopId, TransportMode arrivalMode,
      TransportMode departureMode) {

    public static final Preferences EMPTY = new Preferences(null, null, null, null);
  }

  public Origin {
    name = name.strip();
    countryName = countryName.strip();
  }
}

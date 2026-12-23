package com.serbaros.traveler.trips.domain;

import com.serbaros.traveler.shared.domain.TransportMode;
import java.util.UUID;

/**
 * Dónde se une y deja la ruta un integrante, y en qué viaja. Las paradas son referencias blandas: pueden
 * haberse borrado (02, §9).
 *
 * @param arrivalMode {@code null}: el de su origen
 */
public record Itinerary(UUID joinStopId, UUID leaveStopId, TransportMode arrivalMode,
    TransportMode departureMode, String returnTo) {

  public static final Itinerary EMPTY = new Itinerary(null, null, null, null, "");

  public Itinerary {
    returnTo = returnTo.strip();
  }
}

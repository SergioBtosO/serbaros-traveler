package com.serbaros.traveler.trips.application.port;

import com.serbaros.traveler.shared.application.CurrentUser;
import java.util.UUID;

/** Copia un viaje entero, con lo que tiene en cada módulo y sus archivos. */
public interface TripCopier {

  /**
   * @param title {@code null} conserva el del original
   * @return {@code true} si es una petición repetida
   */
  boolean duplicate(CurrentUser user, UUID tripId, UUID key, UUID newId, String title, boolean includePersonalData);
}

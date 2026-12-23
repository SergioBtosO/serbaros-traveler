package com.serbaros.traveler.trips.application;

import java.util.List;
import java.util.UUID;

/** Quién va y desde dónde hasta dónde, para otros módulos. Sin nombres ni datos personales. No comprueba permisos. */
public interface TripRoster {

  /** @param people en orden de alta, con los de baja */
  record Roster(int tripVersion, boolean hasDates, int membersMin, List<Person> people) {}

  /**
   * @param joinStopId la parada donde se une, suya o de su origen; {@code null}: desde el principio. Es una
   *     referencia blanda: puede no estar en la ruta
   */
  record Person(UUID id, boolean active, boolean confirmed, UUID joinStopId, UUID leaveStopId) {}

  /** Bloquea la raíz del viaje en modo compartido. */
  Roster of(UUID tripId);
}

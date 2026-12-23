package com.serbaros.traveler.shared.application.port;

import com.serbaros.traveler.shared.domain.RateTable;
import java.util.UUID;

/** Las tasas vigentes de un viaje ({@code D-48}). Son de {@code finance}, y {@code bookings} las sella en las partidas. */
public interface TripRates {

  /** La tabla de referencia si el viaje no tiene propias. */
  RateTable of(UUID tripId);
}

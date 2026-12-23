package com.serbaros.traveler.bookings.application.port;

import com.serbaros.traveler.bookings.domain.People;
import com.serbaros.traveler.bookings.domain.RouteSync;
import java.util.UUID;

/** Lo que las reservas miran del viaje y de su plan. */
public interface BookingTrip {

  /** Con la presencia en la ruta de agenda. */
  People people(UUID tripId);

  boolean hasDates(UUID tripId);

  /** La ruta de agenda, con lo que se estima por persona. */
  RouteSync.Route agendaRoute(UUID tripId);

  boolean hasStop(UUID tripId, UUID stopId);
}

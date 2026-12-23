package com.serbaros.traveler.trips.application.port;

import java.util.UUID;

/** Lo que {@code trips} deja en la auditoría (06, §8). Se escribe en la misma transacción. */
public interface TripEvents {

  /** Los de datos personales, solo si la ficha es de otra persona. */
  enum Event {
    TRIP_DELETED, MEMBER_DEACTIVATED, PERSONAL_DATA_READ, PERSONAL_DATA_CHANGED, PERSONAL_DATA_CLEARED
  }

  /** @param memberId {@code null} si es el viaje entero */
  void record(Event event, UUID actor, UUID tripId, UUID memberId);
}

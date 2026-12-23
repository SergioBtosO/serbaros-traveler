package com.serbaros.traveler.bookings.application.port;

import java.util.UUID;

/** Lo que {@code bookings} deja en la auditoría (06, §8). Se escribe en la misma transacción. */
public interface BookingEvents {

  void gateApproved(UUID actor, UUID tripId);

  void gateReopened(UUID actor, UUID tripId);
}

package com.serbaros.traveler.bookings.application.port;

import com.serbaros.traveler.bookings.domain.BookingGate;
import java.time.Instant;
import java.util.UUID;

public interface GateStore {

  BookingGate find(UUID tripId);

  /** Sube la versión. Si ya no es la leída, {@code VERSION_CONFLICT}. */
  BookingGate save(BookingGate before, BookingGate after, UUID changedBy, Instant now);
}

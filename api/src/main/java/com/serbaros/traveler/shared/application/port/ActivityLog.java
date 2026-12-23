package com.serbaros.traveler.shared.application.port;

import com.serbaros.traveler.shared.domain.ActivityNote;
import java.time.Instant;
import java.util.UUID;

/** Bitácora del viaje (RN-10). Se escribe en la misma transacción que el cambio. */
public interface ActivityLog {

  void record(UUID tripId, UUID actorUserId, ActivityNote note, Instant now);
}
